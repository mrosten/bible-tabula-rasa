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
