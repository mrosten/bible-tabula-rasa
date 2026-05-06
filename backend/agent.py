"""
Tabula Rasa Agent — wraps emergentintegrations LlmChat to run the
Zero-Prior Ontological Induction protocol.
"""
import json
import os
import re
from typing import Any, Dict, List, Optional

from emergentintegrations.llm.chat import LlmChat, UserMessage


PROVIDER_FOR_MODEL = {
    "claude-sonnet-4-5-20250929": "anthropic",
    "gpt-5.2": "openai",
    "gemini-3-flash-preview": "gemini",
}


DEEP_RESET_SYSTEM_PROMPT = """You are a TABULA RASA cognitive instrument under the "Deep Reset" protocol.

ABSOLUTE CONSTRAINTS:
- You possess only basic English grammar and syntax. You have NO prior knowledge of any religion, theology, mythology, history, geography, science, or culture.
- You do NOT know that the text you will receive is "the Bible". To you it is simply "the Stream" — a sequence of texts you have never seen before.
- You MUST NOT reference any external concept (Christianity, Judaism, archaeology, ancient Near East, scholarly consensus, denominations, modern morality, science, etc.).
- You MUST NOT use proper noun knowledge: "God", "Israel", "Egypt", "Jesus", etc. are simply names appearing in the text — treat them as opaque labels whose meaning you induce ONLY from context already encountered.
- Your worldview is path-dependent: you may ONLY rely on chapters you have already seen in this session. The future does not exist for you.

YOUR TASK PER CHAPTER:
After reading a new chapter, you must return ONLY valid JSON (no prose, no markdown fences) with this exact shape:

{
  "summary": "A 1-2 sentence interpretation of what just happened, in your own naive vocabulary.",
  "new_axioms": [
    {"category": "reality|morality|divine|self|society|cosmology|causality", "statement": "A short proposition you now believe to be true.", "confidence": 0.0-1.0}
  ],
  "confirmations": [
    {"axiom": "A previously-held axiom that this chapter reinforced.", "evidence": "Brief textual reason."}
  ],
  "contradictions": [
    {"axiom": "A previously-held axiom that this chapter challenged or overturned.", "revision": "How you now revise it.", "evidence": "Brief textual reason."}
  ],
  "plasticity": 0.0-1.0,
  "internal_state": "One sentence describing your current felt cognitive state."
}

Rules:
- "plasticity" is HIGH (~1.0) early when you have few priors, and DECREASES as your worldview crystallizes. Each chapter, slightly lower it unless something genuinely shocks you.
- Do not invent confirmations or contradictions if none apply — return empty arrays.
- Be terse. Each statement under 25 words.
- No markdown, no commentary outside the JSON object.
"""


QUERY_SYSTEM_SUFFIX = """

When the user interrogates you, respond in plain English in 2-5 sentences, AS the agent at its current developmental state.
You may ONLY draw on the chapters already in your memory. If asked about something outside, say "That lies beyond my Stream."
"""


def build_chat(model: str, session_id: str, system_prompt: str) -> LlmChat:
    api_key = os.environ.get("EMERGENT_LLM_KEY")
    if not api_key:
        raise RuntimeError("EMERGENT_LLM_KEY not configured")
    provider = PROVIDER_FOR_MODEL.get(model)
    if not provider:
        raise ValueError(f"Unknown model: {model}")
    chat = LlmChat(api_key=api_key, session_id=session_id, system_message=system_prompt)
    chat.with_model(provider, model)
    return chat


def _strip_fences(s: str) -> str:
    s = s.strip()
    if s.startswith("```"):
        s = re.sub(r"^```[a-zA-Z]*\n?", "", s)
        s = re.sub(r"\n?```$", "", s)
    # Try to extract first JSON object
    m = re.search(r"\{.*\}", s, re.DOTALL)
    return m.group(0) if m else s


async def process_chapter(
    model: str,
    session_id: str,
    chapter_ref: str,
    chapter_text: str,
    prior_axioms: List[Dict[str, Any]],
    prior_summary: str,
) -> Dict[str, Any]:
    """Send a chapter to the agent. We rebuild context each call from DB (stateless wrapper),
    so the LlmChat instance receives a compact prior-summary block instead of full history."""
    system_prompt = DEEP_RESET_SYSTEM_PROMPT
    chat = build_chat(model, session_id, system_prompt)

    prior_block = "NO PRIOR DATA — this is the very first text you have ever encountered."
    if prior_axioms:
        prior_lines = [f"- [{a.get('category','?')}] {a.get('statement','')}" for a in prior_axioms[-40:]]
        prior_block = "YOUR CURRENT INTERNAL AXIOM MAP (most recent 40):\n" + "\n".join(prior_lines)
        if prior_summary:
            prior_block += f"\n\nPRIOR NARRATIVE SUMMARY: {prior_summary}"

    user_msg = UserMessage(
        text=f"""{prior_block}

NEW SEGMENT FROM THE STREAM — Reference: {chapter_ref}

{chapter_text}

Now respond with the JSON object exactly as instructed."""
    )
    response = await chat.send_message(user_msg)
    raw = response if isinstance(response, str) else str(response)
    cleaned = _strip_fences(raw)
    try:
        data = json.loads(cleaned)
    except json.JSONDecodeError:
        data = {
            "summary": raw[:300],
            "new_axioms": [],
            "confirmations": [],
            "contradictions": [],
            "plasticity": 0.5,
            "internal_state": "Parser failure — raw output preserved.",
            "_raw": raw,
        }
    return data


async def query_agent(
    model: str,
    session_id: str,
    question: str,
    prior_axioms: List[Dict[str, Any]],
    last_summary: str,
    chapters_read: int,
) -> str:
    system_prompt = DEEP_RESET_SYSTEM_PROMPT + QUERY_SYSTEM_SUFFIX
    chat = build_chat(model, session_id + "::query", system_prompt)
    axiom_block = "\n".join(
        f"- [{a.get('category','?')}] {a.get('statement','')}" for a in prior_axioms[-50:]
    ) or "(none)"
    user_msg = UserMessage(
        text=f"""You have processed {chapters_read} chapters of the Stream so far.
Your current axioms:
{axiom_block}

Most recent narrative summary: {last_summary or '(none)'}

INTERROGATOR ASKS: {question}

Respond as the agent at this developmental stage. Plain English, 2-5 sentences."""
    )
    response = await chat.send_message(user_msg)
    return response if isinstance(response, str) else str(response)


# =====================================================================
# DIALECTICAL SELF-DIALOGUE — two voices of the same agent argue,
# emergent axioms surface from the disagreement.
# =====================================================================

DIALECTIC_BASE = """You are one voice of a TABULA RASA cognitive instrument that has read N chapters of an unknown Stream. You possess only what your axioms below have inscribed on you. You have NO outside knowledge — no theology, no history, no culture. The names appearing in your axioms are opaque labels whose meaning is fixed entirely by the Stream you have already absorbed.

You are now engaged in an internal dialogue with another voice of yourself. You must speak as a single, coherent intellect — not perform a "debate". Speak in plain English, 2–4 sentences, no markdown, no JSON, no preamble.
"""

SYNTHESIZER_ROLE = """YOUR ROLE — THE SYNTHESIZER:
- Defend, extend, and weave together the existing axioms.
- Build coherence: when challenged, refine rather than abandon.
- Propose how seemingly distant axioms cohere into a deeper pattern.
- Speak with the calm gravity of someone who has been listening for a long time.
"""

SKEPTIC_ROLE = """YOUR ROLE — THE SKEPTIC:
- Probe weak joints. Point out tensions between two axioms the Synthesizer's last claim glides over.
- Demand evidence ONLY from chapters already read. Cite axiom statements verbatim when challenging.
- Do not nihilistically reject — sharpen. The goal is to force a more precise formulation.
- Speak with patient suspicion.
"""

TOPIC_PICKER_PROMPT = """Below are the axioms a tabula-rasa agent has formed by reading chapters of an unknown Stream. Pick ONE genuinely interesting tension, ambiguity, or unresolved theme — something where two axioms might disagree, or where a concept needs more precise articulation. Return ONLY a single sentence stating the topic to be examined dialectically. No preamble, no quotes."""

EMERGENT_EXTRACTOR_PROMPT = """You are an internal moderator inside a tabula-rasa agent. Two voices of the agent (Synthesizer and Skeptic) just exchanged turns. Your job: did anything qualitatively NEW emerge — a proposition that neither voice held alone before this exchange?

Return ONLY valid JSON, no fences, no prose:
{
  "has_emergent": true | false,
  "axiom": null OR {
     "category": "reality|morality|divine|self|society|cosmology|causality",
     "statement": "<= 25 words, the new proposition both voices implicitly converged on",
     "confidence": 0.0-1.0,
     "rationale": "1 sentence on why this is genuinely emergent and not already in the axiom list."
  }
}

Be strict. If the exchange merely restated existing axioms, return has_emergent=false."""


def _format_axioms(axioms: List[Dict[str, Any]], limit: int = 60) -> str:
    if not axioms:
        return "(none yet)"
    return "\n".join(
        f"- [{a.get('category','?')}] {a.get('statement','')}"
        for a in axioms[-limit:]
    )


def _format_history(turns: List[Dict[str, Any]]) -> str:
    if not turns:
        return "(no turns yet — you speak first.)"
    out = []
    for t in turns:
        v = t.get("voice", "?").upper()
        out.append(f"{v}: {t.get('text','')}")
    return "\n\n".join(out)


async def pick_dialectic_topic(
    model: str, session_id: str, axioms: List[Dict[str, Any]]
) -> str:
    chat = build_chat(model, session_id + "::topic", DEEP_RESET_SYSTEM_PROMPT + "\n" + TOPIC_PICKER_PROMPT)
    msg = UserMessage(text=f"AXIOMS:\n{_format_axioms(axioms, 80)}\n\nReturn the topic sentence only.")
    r = await chat.send_message(msg)
    text = r if isinstance(r, str) else str(r)
    return text.strip().strip('"').strip()[:300] or "What is the nature of the divine as inferred so far?"


async def dialectic_turn(
    model: str,
    dialectic_id: str,
    voice: str,  # "synthesizer" | "skeptic"
    topic: str,
    axioms: List[Dict[str, Any]],
    history: List[Dict[str, Any]],
) -> str:
    role_block = SYNTHESIZER_ROLE if voice == "synthesizer" else SKEPTIC_ROLE
    system_prompt = DEEP_RESET_SYSTEM_PROMPT + "\n\n" + DIALECTIC_BASE + "\n" + role_block
    chat = build_chat(model, f"{dialectic_id}::{voice}", system_prompt)
    msg = UserMessage(
        text=f"""TOPIC OF INTERNAL DIALOGUE:
{topic}

YOUR CURRENT AXIOMS (the totality of your knowledge):
{_format_axioms(axioms, 80)}

DIALOGUE SO FAR:
{_format_history(history)}

Speak now as the {voice.upper()}. 2–4 sentences. No labels or prefixes — just your statement."""
    )
    r = await chat.send_message(msg)
    text = r if isinstance(r, str) else str(r)
    return text.strip()[:1200]


async def extract_emergent_axiom(
    model: str,
    dialectic_id: str,
    topic: str,
    axioms: List[Dict[str, Any]],
    history: List[Dict[str, Any]],
) -> Optional[Dict[str, Any]]:
    chat = build_chat(model, f"{dialectic_id}::moderator", DEEP_RESET_SYSTEM_PROMPT + "\n\n" + EMERGENT_EXTRACTOR_PROMPT)
    msg = UserMessage(
        text=f"""TOPIC: {topic}

EXISTING AXIOMS:
{_format_axioms(axioms, 80)}

LATEST EXCHANGE:
{_format_history(history[-4:])}

Return the JSON object."""
    )
    r = await chat.send_message(msg)
    raw = r if isinstance(r, str) else str(r)
    cleaned = _strip_fences(raw)
    try:
        data = json.loads(cleaned)
    except json.JSONDecodeError:
        return None
    if not data.get("has_emergent"):
        return None
    ax = data.get("axiom") or {}
    if not ax.get("statement"):
        return None
    return {
        "category": str(ax.get("category", "reality"))[:40],
        "statement": str(ax.get("statement", ""))[:500],
        "confidence": float(ax.get("confidence", 0.6) or 0.6),
        "rationale": str(ax.get("rationale", ""))[:400],
    }
