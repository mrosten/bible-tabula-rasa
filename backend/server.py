from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import uuid
import httpx
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone

from bible_data import BIBLE_BOOKS, TOTAL_CHAPTERS, get_chapter_index, get_book_chapter_at
from agent import (
    process_chapter,
    query_agent,
    PROVIDER_FOR_MODEL,
    pick_dialectic_topic,
    dialectic_turn,
    extract_emergent_axiom,
)


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI(title="Path-Dependent Tabula Rasa")
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


# ---------- Models ----------
class CreateSessionInput(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    model: str

class Axiom(BaseModel):
    id: str
    category: str
    statement: str
    confidence: float
    chapter_index: int
    chapter_ref: str
    status: str = "active"  # "active" | "revised"

class CorrectionEntry(BaseModel):
    id: str
    chapter_index: int
    chapter_ref: str
    kind: str  # "confirmation" | "contradiction" | "summary"
    axiom: Optional[str] = None
    evidence: Optional[str] = None
    revision: Optional[str] = None
    text: Optional[str] = None
    timestamp: str

class ChapterRecord(BaseModel):
    chapter_index: int
    chapter_ref: str
    summary: str
    plasticity: float
    internal_state: str
    timestamp: str

class Session(BaseModel):
    id: str
    name: str
    model: str
    created_at: str
    chapters_processed: int
    last_chapter_ref: Optional[str] = None
    plasticity: float = 1.0
    last_internal_state: str = "Pre-genesis. Empty slate."
    last_summary: str = ""


# ---------- Bible text fetch & cache ----------
async def fetch_chapter_text(book: str, chapter: int) -> Dict[str, Any]:
    cache_key = f"{book}::{chapter}"
    cached = await db.bible_cache.find_one({"_id": cache_key}, {"_id": 0, "text": 1, "verses": 1, "reference": 1})
    if cached:
        return cached
    url = f"https://bible-api.com/{book.replace(' ', '+')}+{chapter}?translation=web"
    async with httpx.AsyncClient(timeout=30.0) as client_h:
        r = await client_h.get(url)
        r.raise_for_status()
        data = r.json()
    text = "".join(v.get("text", "") for v in data.get("verses", []))
    record = {
        "_id": cache_key,
        "reference": data.get("reference", f"{book} {chapter}"),
        "text": text.strip(),
        "verses": data.get("verses", []),
    }
    await db.bible_cache.insert_one(record)
    return {"text": record["text"], "verses": record["verses"], "reference": record["reference"]}


# ---------- Routes ----------
@api_router.get("/")
async def root():
    return {"message": "Path-Dependent Tabula Rasa", "total_chapters": TOTAL_CHAPTERS}


@api_router.get("/bible/structure")
async def bible_structure():
    return {"books": BIBLE_BOOKS, "total_chapters": TOTAL_CHAPTERS}


@api_router.get("/bible/chapter/{book}/{chapter}")
async def get_bible_chapter(book: str, chapter: int):
    try:
        return await fetch_chapter_text(book, chapter)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Bible source error: {e}")


@api_router.get("/models")
async def list_models():
    return {
        "models": [
            {"id": "claude-sonnet-4-5-20250929", "label": "Claude Sonnet 4.5", "provider": "anthropic"},
            {"id": "gpt-5.2", "label": "GPT-5.2", "provider": "openai"},
            {"id": "gemini-3-flash-preview", "label": "Gemini 3 Flash", "provider": "gemini"},
        ]
    }


@api_router.post("/sessions", response_model=Session)
async def create_session(payload: CreateSessionInput):
    if payload.model not in PROVIDER_FOR_MODEL:
        raise HTTPException(status_code=400, detail="Unknown model")
    session_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    doc = {
        "_id": session_id,
        "id": session_id,
        "name": payload.name,
        "model": payload.model,
        "created_at": now,
        "chapters_processed": 0,
        "last_chapter_ref": None,
        "plasticity": 1.0,
        "last_internal_state": "Pre-genesis. Empty slate.",
        "last_summary": "",
    }
    await db.sessions.insert_one(doc)
    return Session(**{k: v for k, v in doc.items() if k != "_id"})


@api_router.get("/sessions", response_model=List[Session])
async def list_sessions():
    rows = await db.sessions.find({}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return [Session(**r) for r in rows]


@api_router.get("/sessions/{session_id}")
async def get_session(session_id: str, limit: int = 300, before_chapter: Optional[int] = None):
    """Paginated session fetch. Returns the MOST RECENT `limit` axioms / log / chapters.
    Use `before_chapter` to page older data. Counts are always full."""
    s = await db.sessions.find_one({"id": session_id}, {"_id": 0})
    if not s:
        raise HTTPException(404, "Session not found")
    limit = max(1, min(limit, 2000))

    ax_q: Dict[str, Any] = {"session_id": session_id}
    log_q: Dict[str, Any] = {"session_id": session_id}
    ch_q: Dict[str, Any] = {"session_id": session_id}
    if before_chapter is not None:
        ax_q["chapter_index"] = {"$lt": before_chapter}
        log_q["chapter_index"] = {"$lt": before_chapter}
        ch_q["chapter_index"] = {"$lt": before_chapter}

    # Sort descending (most recent), limit, then reverse for ascending render order.
    axioms = await db.axioms.find(ax_q, {"_id": 0, "session_id": 0}).sort("chapter_index", -1).limit(limit).to_list(limit)
    axioms.reverse()
    log = await db.correction_log.find(log_q, {"_id": 0, "session_id": 0}).sort("chapter_index", -1).limit(limit).to_list(limit)
    log.reverse()
    chapters = await db.chapter_records.find(ch_q, {"_id": 0, "session_id": 0}).sort("chapter_index", -1).limit(limit).to_list(limit)
    chapters.reverse()

    total_axioms = await db.axioms.count_documents({"session_id": session_id})
    total_log = await db.correction_log.count_documents({"session_id": session_id})
    total_chapters = await db.chapter_records.count_documents({"session_id": session_id})

    oldest_loaded = axioms[0]["chapter_index"] if axioms else None
    oldest_log = log[0]["chapter_index"] if log else None

    return {
        "session": s,
        "axioms": axioms,
        "log": log,
        "chapters": chapters,
        "counts": {"axioms": total_axioms, "log": total_log, "chapters": total_chapters},
        "has_more": {
            "axioms": len(axioms) < total_axioms if before_chapter is None else oldest_loaded is not None and oldest_loaded > 0,
            "log": len(log) < total_log if before_chapter is None else oldest_log is not None and oldest_log > 0,
        },
        "oldest_loaded_chapter_index": oldest_loaded,
    }


@api_router.get("/sessions/{session_id}/axioms")
async def list_axioms_page(
    session_id: str,
    before_chapter_index: Optional[int] = None,
    limit: int = 200,
):
    """Page older axioms (strictly < before_chapter_index). Returns ascending order."""
    limit = max(1, min(limit, 2000))
    q: Dict[str, Any] = {"session_id": session_id}
    if before_chapter_index is not None:
        q["chapter_index"] = {"$lt": before_chapter_index}
    items = await db.axioms.find(q, {"_id": 0, "session_id": 0}).sort("chapter_index", -1).limit(limit).to_list(limit)
    items.reverse()
    oldest = items[0]["chapter_index"] if items else None
    has_more = oldest is not None and oldest > 0
    return {"items": items, "has_more": has_more, "oldest_loaded_chapter_index": oldest}


@api_router.get("/sessions/{session_id}/log")
async def list_log_page(
    session_id: str,
    before_chapter_index: Optional[int] = None,
    limit: int = 200,
):
    limit = max(1, min(limit, 2000))
    q: Dict[str, Any] = {"session_id": session_id}
    if before_chapter_index is not None:
        q["chapter_index"] = {"$lt": before_chapter_index}
    items = await db.correction_log.find(q, {"_id": 0, "session_id": 0}).sort("chapter_index", -1).limit(limit).to_list(limit)
    items.reverse()
    oldest = items[0]["chapter_index"] if items else None
    has_more = oldest is not None and oldest > 0
    return {"items": items, "has_more": has_more, "oldest_loaded_chapter_index": oldest}


@api_router.get("/sessions/{session_id}/export")
async def export_session(session_id: str, format: str = "json"):
    """Read-only export of everything the agent has learned. format = json | markdown"""
    s = await db.sessions.find_one({"id": session_id}, {"_id": 0})
    if not s:
        raise HTTPException(404, "Session not found")
    axioms = await db.axioms.find({"session_id": session_id}, {"_id": 0, "session_id": 0}).sort("chapter_index", 1).to_list(5000)
    log = await db.correction_log.find({"session_id": session_id}, {"_id": 0, "session_id": 0}).sort("chapter_index", 1).to_list(20000)
    chapters = await db.chapter_records.find({"session_id": session_id}, {"_id": 0, "session_id": 0}).sort("chapter_index", 1).to_list(5000)
    queries = await db.queries.find({"session_id": session_id}, {"_id": 0, "session_id": 0}).sort("timestamp", 1).to_list(5000)

    if format == "json":
        from fastapi.responses import JSONResponse
        payload = {
            "exported_at": datetime.now(timezone.utc).isoformat(),
            "session": s,
            "axioms": axioms,
            "self_correction_log": log,
            "chapter_records": chapters,
            "interrogations": queries,
        }
        slug = "".join(c if c.isalnum() else "-" for c in s["name"]).strip("-").lower() or "agent"
        filename = f"tabula-rasa_{slug}_{s['chapters_processed']}ch.json"
        return JSONResponse(
            content=payload,
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

    # markdown export
    from fastapi.responses import PlainTextResponse
    lines: List[str] = []
    lines.append("# Tabula Rasa — Worldview Export")
    lines.append("")
    lines.append(f"- **Agent**: {s['name']}")
    lines.append(f"- **Cognitive substrate**: `{s['model']}`")
    lines.append(f"- **Created**: {s['created_at']}")
    lines.append(f"- **Chapters processed**: {s['chapters_processed']} / {TOTAL_CHAPTERS}")
    lines.append(f"- **Last chapter**: {s.get('last_chapter_ref') or '—'}")
    lines.append(f"- **Plasticity**: {s.get('plasticity', 0):.2f}")
    lines.append(f"- **Declared internal state**: _{s.get('last_internal_state','')}_")
    lines.append("")
    lines.append("---")
    lines.append("")

    # Axioms grouped by category
    lines.append("## Internal Axiom Map")
    lines.append("")
    by_cat: Dict[str, List[Dict[str, Any]]] = {}
    for a in axioms:
        by_cat.setdefault(a.get("category", "uncategorized"), []).append(a)
    cat_order = ["divine", "reality", "morality", "self", "society", "cosmology", "causality"]
    ordered = [c for c in cat_order if c in by_cat] + [c for c in by_cat if c not in cat_order]
    for cat in ordered:
        lines.append(f"### {cat.title()} ({len(by_cat[cat])})")
        lines.append("")
        for a in by_cat[cat]:
            lines.append(f"- **[{a.get('chapter_ref','?')}]** {a.get('statement','')} _(confidence {float(a.get('confidence',0)):.2f})_")
        lines.append("")
    lines.append("---")
    lines.append("")

    # Per-chapter trace
    lines.append("## Path-Dependent Trace (chapter by chapter)")
    lines.append("")
    chap_to_log: Dict[int, List[Dict[str, Any]]] = {}
    for e in log:
        chap_to_log.setdefault(e["chapter_index"], []).append(e)
    for ch in chapters:
        lines.append(f"### {ch['chapter_ref']}")
        lines.append("")
        lines.append(f"_Internal state_: {ch.get('internal_state','')}  ")
        lines.append(f"_Plasticity_: {float(ch.get('plasticity',0)):.2f}  ")
        if ch.get("summary"):
            lines.append(f"_Summary_: {ch['summary']}")
        lines.append("")
        events = chap_to_log.get(ch["chapter_index"], [])
        confirms = [e for e in events if e["kind"] == "confirmation"]
        contras = [e for e in events if e["kind"] == "contradiction"]
        new_ax = [a for a in axioms if a["chapter_index"] == ch["chapter_index"]]
        if new_ax:
            lines.append("**New axioms emitted:**")
            for a in new_ax:
                lines.append(f"- [{a.get('category','?')}] {a.get('statement','')} ({float(a.get('confidence',0)):.2f})")
            lines.append("")
        if confirms:
            lines.append("**Confirmations:**")
            for c in confirms:
                lines.append(f"- ✓ \"{c.get('axiom','')}\" — {c.get('evidence','')}")
            lines.append("")
        if contras:
            lines.append("**Contradictions / Revisions:**")
            for c in contras:
                lines.append(f"- ⚠ \"{c.get('axiom','')}\" → revised: {c.get('revision','')} _( {c.get('evidence','')} )_")
            lines.append("")

    if queries:
        lines.append("---")
        lines.append("")
        lines.append("## Interrogations")
        lines.append("")
        for q in queries:
            lines.append(f"**Q (@ chapter {q.get('chapters_at_query',0)})**: {q.get('question','')}")
            lines.append("")
            lines.append(f"**A**: {q.get('answer','')}")
            lines.append("")

    md = "\n".join(lines)
    slug = "".join(c if c.isalnum() else "-" for c in s["name"]).strip("-").lower() or "agent"
    filename = f"tabula-rasa_{slug}_{s['chapters_processed']}ch.md"
    return PlainTextResponse(
        content=md,
        media_type="text/markdown",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@api_router.delete("/sessions/{session_id}")
async def delete_session(session_id: str):
    await db.sessions.delete_one({"id": session_id})
    await db.axioms.delete_many({"session_id": session_id})
    await db.correction_log.delete_many({"session_id": session_id})
    await db.chapter_records.delete_many({"session_id": session_id})
    return {"deleted": True}


@api_router.post("/sessions/{session_id}/process-next")
async def process_next(session_id: str):
    s = await db.sessions.find_one({"id": session_id}, {"_id": 0})
    if not s:
        raise HTTPException(404, "Session not found")
    next_idx = s["chapters_processed"]
    if next_idx >= TOTAL_CHAPTERS:
        raise HTTPException(400, "All chapters processed.")
    bc = get_book_chapter_at(next_idx)
    if not bc:
        raise HTTPException(500, "Index error")
    book, chap = bc
    chapter_ref = f"{book} {chap}"

    try:
        text_data = await fetch_chapter_text(book, chap)
    except Exception as e:
        raise HTTPException(502, f"Bible source error: {e}")

    prior_axioms = await db.axioms.find(
        {"session_id": session_id, "status": "active"}, {"_id": 0}
    ).sort("chapter_index", 1).to_list(2000)

    try:
        result = await process_chapter(
            model=s["model"],
            session_id=session_id,
            chapter_ref=chapter_ref,
            chapter_text=text_data["text"],
            prior_axioms=prior_axioms,
            prior_summary=s.get("last_summary", ""),
        )
    except Exception as e:
        logger.exception("LLM error")
        raise HTTPException(500, f"Agent error: {e}")

    now = datetime.now(timezone.utc).isoformat()
    new_axioms_in: List[Dict[str, Any]] = []
    for a in result.get("new_axioms", []) or []:
        new_axioms_in.append({
            "id": str(uuid.uuid4()),
            "session_id": session_id,
            "category": str(a.get("category", "reality"))[:40],
            "statement": str(a.get("statement", ""))[:500],
            "confidence": float(a.get("confidence", 0.7) or 0.7),
            "chapter_index": next_idx,
            "chapter_ref": chapter_ref,
            "status": "active",
        })
    if new_axioms_in:
        await db.axioms.insert_many(new_axioms_in)

    log_entries: List[Dict[str, Any]] = []
    for c in result.get("confirmations", []) or []:
        log_entries.append({
            "id": str(uuid.uuid4()),
            "session_id": session_id,
            "chapter_index": next_idx,
            "chapter_ref": chapter_ref,
            "kind": "confirmation",
            "axiom": str(c.get("axiom", ""))[:500],
            "evidence": str(c.get("evidence", ""))[:500],
            "revision": None,
            "text": None,
            "timestamp": now,
        })
    for c in result.get("contradictions", []) or []:
        log_entries.append({
            "id": str(uuid.uuid4()),
            "session_id": session_id,
            "chapter_index": next_idx,
            "chapter_ref": chapter_ref,
            "kind": "contradiction",
            "axiom": str(c.get("axiom", ""))[:500],
            "evidence": str(c.get("evidence", ""))[:500],
            "revision": str(c.get("revision", ""))[:500],
            "text": None,
            "timestamp": now,
        })
    log_entries.append({
        "id": str(uuid.uuid4()),
        "session_id": session_id,
        "chapter_index": next_idx,
        "chapter_ref": chapter_ref,
        "kind": "summary",
        "axiom": None,
        "evidence": None,
        "revision": None,
        "text": str(result.get("summary", ""))[:1000],
        "timestamp": now,
    })
    if log_entries:
        await db.correction_log.insert_many(log_entries)

    chapter_record = {
        "session_id": session_id,
        "chapter_index": next_idx,
        "chapter_ref": chapter_ref,
        "summary": str(result.get("summary", ""))[:1000],
        "plasticity": float(result.get("plasticity", 0.5) or 0.5),
        "internal_state": str(result.get("internal_state", ""))[:300],
        "timestamp": now,
    }
    await db.chapter_records.insert_one(chapter_record)

    new_plasticity = float(result.get("plasticity", s.get("plasticity", 1.0)) or 0.5)
    await db.sessions.update_one(
        {"id": session_id},
        {"$set": {
            "chapters_processed": next_idx + 1,
            "last_chapter_ref": chapter_ref,
            "plasticity": new_plasticity,
            "last_internal_state": chapter_record["internal_state"],
            "last_summary": chapter_record["summary"],
        }},
    )

    return {
        "chapter_ref": chapter_ref,
        "chapter_index": next_idx,
        "summary": chapter_record["summary"],
        "plasticity": new_plasticity,
        "internal_state": chapter_record["internal_state"],
        "new_axioms": [{k: v for k, v in a.items() if k not in ("session_id", "_id")} for a in new_axioms_in],
        "log_entries": [{k: v for k, v in e.items() if k not in ("session_id", "_id")} for e in log_entries],
        "chapters_processed": next_idx + 1,
        "total_chapters": TOTAL_CHAPTERS,
    }


class QueryInput(BaseModel):
    question: str = Field(min_length=1, max_length=500)


@api_router.post("/sessions/{session_id}/query")
async def interrogate(session_id: str, payload: QueryInput):
    s = await db.sessions.find_one({"id": session_id}, {"_id": 0})
    if not s:
        raise HTTPException(404, "Session not found")
    axioms = await db.axioms.find(
        {"session_id": session_id, "status": "active"}, {"_id": 0}
    ).sort("chapter_index", 1).to_list(2000)
    try:
        answer = await query_agent(
            model=s["model"],
            session_id=session_id,
            question=payload.question,
            prior_axioms=axioms,
            last_summary=s.get("last_summary", ""),
            chapters_read=s.get("chapters_processed", 0),
        )
    except Exception as e:
        logger.exception("Query error")
        raise HTTPException(500, f"Agent error: {e}")
    record = {
        "id": str(uuid.uuid4()),
        "session_id": session_id,
        "question": payload.question,
        "answer": answer,
        "chapters_at_query": s.get("chapters_processed", 0),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    await db.queries.insert_one(record)
    return {k: v for k, v in record.items() if k not in ("session_id", "_id")}


@api_router.get("/sessions/{session_id}/queries")
async def list_queries(session_id: str):
    rows = await db.queries.find({"session_id": session_id}, {"_id": 0, "session_id": 0}).sort("timestamp", -1).to_list(200)
    return rows


# =====================================================================
# DIALECTICAL SELF-DIALOGUE ENDPOINTS (additive — uses NEW collections only)
# =====================================================================

class DialecticStartInput(BaseModel):
    topic: Optional[str] = None


async def _load_session_axioms(session_id: str) -> List[Dict[str, Any]]:
    return await db.axioms.find(
        {"session_id": session_id, "status": "active"}, {"_id": 0}
    ).sort("chapter_index", 1).to_list(2000)


async def _load_dialectic_turns(dialectic_id: str) -> List[Dict[str, Any]]:
    return await db.dialectic_turns.find(
        {"dialectic_id": dialectic_id}, {"_id": 0}
    ).sort("turn_index", 1).to_list(2000)


@api_router.post("/sessions/{session_id}/dialectic/start")
async def start_dialectic(session_id: str, payload: DialecticStartInput):
    s = await db.sessions.find_one({"id": session_id}, {"_id": 0})
    if not s:
        raise HTTPException(404, "Session not found")
    if s.get("chapters_processed", 0) == 0:
        raise HTTPException(400, "Agent has read nothing yet — cannot dialogue with itself.")

    axioms = await _load_session_axioms(session_id)

    topic = (payload.topic or "").strip()
    auto_topic = False
    if not topic:
        try:
            topic = await pick_dialectic_topic(s["model"], session_id, axioms)
            auto_topic = True
        except Exception as e:
            logger.exception("Topic pick failed")
            raise HTTPException(500, f"Topic generation error: {e}")

    did = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    dialectic_doc = {
        "id": did,
        "session_id": session_id,
        "topic": topic,
        "topic_auto": auto_topic,
        "started_at": now,
        "started_at_chapter": s.get("chapters_processed", 0),
        "status": "active",
        "turn_count": 0,
        "emergent_count": 0,
    }
    await db.dialectic_sessions.insert_one(dialectic_doc)
    return {k: v for k, v in dialectic_doc.items() if k != "_id"}


@api_router.post("/dialectics/{dialectic_id}/turn")
async def dialectic_next_turn(dialectic_id: str):
    d = await db.dialectic_sessions.find_one({"id": dialectic_id}, {"_id": 0})
    if not d:
        raise HTTPException(404, "Dialectic not found")
    if d["status"] != "active":
        raise HTTPException(400, "Dialectic is not active.")
    s = await db.sessions.find_one({"id": d["session_id"]}, {"_id": 0})
    if not s:
        raise HTTPException(404, "Parent session not found")

    axioms = await _load_session_axioms(d["session_id"])
    history = await _load_dialectic_turns(dialectic_id)

    # Determine next role: synthesizer first, then alternate (count only voice turns, not moderator)
    voice_turns = [t for t in history if t["voice"] in ("synthesizer", "skeptic")]
    next_voice = "synthesizer" if (len(voice_turns) % 2 == 0) else "skeptic"

    try:
        text = await dialectic_turn(
            model=s["model"],
            dialectic_id=dialectic_id,
            voice=next_voice,
            topic=d["topic"],
            axioms=axioms,
            history=history,
        )
    except Exception as e:
        logger.exception("Dialectic turn error")
        raise HTTPException(500, f"Dialectic turn error: {e}")

    now = datetime.now(timezone.utc).isoformat()
    turn_doc = {
        "id": str(uuid.uuid4()),
        "dialectic_id": dialectic_id,
        "session_id": d["session_id"],
        "turn_index": len(history),
        "voice": next_voice,
        "text": text,
        "timestamp": now,
        "emergent_axiom_id": None,
    }
    await db.dialectic_turns.insert_one(turn_doc)
    new_history = history + [{k: v for k, v in turn_doc.items() if k != "_id"}]

    emergent_axiom_payload = None
    moderator_turn_payload = None

    # After every skeptic turn (i.e. after a synth+skeptic pair), run extractor.
    if next_voice == "skeptic":
        try:
            emergent = await extract_emergent_axiom(
                model=s["model"],
                dialectic_id=dialectic_id,
                topic=d["topic"],
                axioms=axioms,
                history=new_history,
            )
        except Exception:
            logger.exception("Emergent extractor failed (non-fatal)")
            emergent = None

        if emergent:
            ax_doc = {
                "id": str(uuid.uuid4()),
                "session_id": d["session_id"],
                "category": emergent["category"],
                "statement": emergent["statement"],
                "confidence": emergent["confidence"],
                "chapter_index": s.get("chapters_processed", 1) - 1,
                "chapter_ref": f"Dialectic@{s.get('chapters_processed', 0)}ch",
                "status": "active",
                "provenance": "dialectic",
                "dialectic_id": dialectic_id,
                "rationale": emergent.get("rationale", ""),
                "created_at": now,
            }
            await db.axioms.insert_one(ax_doc)

            mod_turn = {
                "id": str(uuid.uuid4()),
                "dialectic_id": dialectic_id,
                "session_id": d["session_id"],
                "turn_index": len(new_history),
                "voice": "moderator",
                "text": f"Emergent axiom: \"{emergent['statement']}\" — {emergent.get('rationale','')}",
                "timestamp": now,
                "emergent_axiom_id": ax_doc["id"],
            }
            await db.dialectic_turns.insert_one(mod_turn)
            await db.dialectic_sessions.update_one(
                {"id": dialectic_id},
                {"$inc": {"emergent_count": 1, "turn_count": 2}},
            )
            emergent_axiom_payload = {k: v for k, v in ax_doc.items() if k not in ("session_id", "_id")}
            moderator_turn_payload = {k: v for k, v in mod_turn.items() if k not in ("session_id", "_id")}
        else:
            await db.dialectic_sessions.update_one(
                {"id": dialectic_id}, {"$inc": {"turn_count": 1}}
            )
    else:
        await db.dialectic_sessions.update_one(
            {"id": dialectic_id}, {"$inc": {"turn_count": 1}}
        )

    return {
        "turn": {k: v for k, v in turn_doc.items() if k not in ("session_id", "_id")},
        "moderator_turn": moderator_turn_payload,
        "emergent_axiom": emergent_axiom_payload,
    }


@api_router.post("/dialectics/{dialectic_id}/stop")
async def stop_dialectic(dialectic_id: str):
    r = await db.dialectic_sessions.update_one(
        {"id": dialectic_id}, {"$set": {"status": "complete"}}
    )
    if r.matched_count == 0:
        raise HTTPException(404, "Dialectic not found")
    return {"stopped": True}


@api_router.get("/sessions/{session_id}/dialectics")
async def list_dialectics(session_id: str):
    rows = await db.dialectic_sessions.find(
        {"session_id": session_id}, {"_id": 0}
    ).sort("started_at", -1).to_list(100)
    return rows


@api_router.get("/dialectics/{dialectic_id}")
async def get_dialectic(dialectic_id: str):
    d = await db.dialectic_sessions.find_one({"id": dialectic_id}, {"_id": 0})
    if not d:
        raise HTTPException(404, "Dialectic not found")
    turns = await db.dialectic_turns.find(
        {"dialectic_id": dialectic_id}, {"_id": 0, "session_id": 0}
    ).sort("turn_index", 1).to_list(2000)
    return {"dialectic": d, "turns": turns}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
