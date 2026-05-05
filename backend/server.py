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
from agent import process_chapter, query_agent, PROVIDER_FOR_MODEL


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
async def get_session(session_id: str):
    s = await db.sessions.find_one({"id": session_id}, {"_id": 0})
    if not s:
        raise HTTPException(404, "Session not found")
    axioms = await db.axioms.find({"session_id": session_id}, {"_id": 0, "session_id": 0}).sort("chapter_index", 1).to_list(2000)
    log = await db.correction_log.find({"session_id": session_id}, {"_id": 0, "session_id": 0}).sort("chapter_index", 1).to_list(5000)
    chapters = await db.chapter_records.find({"session_id": session_id}, {"_id": 0, "session_id": 0}).sort("chapter_index", 1).to_list(2000)
    return {"session": s, "axioms": axioms, "log": log, "chapters": chapters}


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
