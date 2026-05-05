# Path-Dependent Tabula Rasa — PRD

## Original Problem Statement
A philosophical/research instrument that conceptualizes worldview formation as a path-dependent, temporal evolution. An AI agent moves from a "baby" state (no semantic priors) to a crystallized ontological framework by reading the Bible chapter-by-chapter under a "Deep Reset" protocol. The agent must induce all axioms strictly from the text, never invoking external religious/cultural/historical knowledge.

## User Personas
- **Researchers / philosophers** observing how a worldview forms from a single corpus.
- **Theologians / digital humanists** comparing how different LLM substrates internalize the same canon.
- **Curious tinkerers** who want to interrogate a "naive consciousness" that has read N chapters.

## Architecture
- **Backend**: FastAPI + Motor (MongoDB), `emergentintegrations.LlmChat` for unified LLM calls (Claude Sonnet 4.5 / GPT-5.2 / Gemini 3 Flash) via the Emergent Universal Key.
- **Bible source**: `bible-api.com` (public-domain WEB), chapters fetched on demand and cached in `bible_cache` collection.
- **Agent protocol**: Each `process-next` call sends the current chapter + a compact summary of the agent's prior axioms back through the LLM with a strict Deep-Reset system prompt. The LLM returns structured JSON: `summary`, `new_axioms[]`, `confirmations[]`, `contradictions[]`, `plasticity`, `internal_state`.
- **Frontend**: React (CRA) + Tailwind + Shadcn/UI, custom dark "Digital Monastery / Neural Observatory" theme (gold #D4AF37, lapis #1E3A8A, Cormorant Garamond + IBM Plex Sans/Mono).

## Implemented (Feb 2026)
- POST/GET/DELETE `/api/sessions`
- GET `/api/sessions/{id}` (returns session + axioms + log + chapter records)
- POST `/api/sessions/{id}/process-next` — advance one chapter, run LLM, persist axioms & log
- POST `/api/sessions/{id}/query` — interrogate the agent at its current developmental state
- GET `/api/bible/structure`, `/api/bible/chapter/{book}/{chapter}`
- Frontend: Genesis Console (instantiate agent), Dashboard (Reading Timeline / Plasticity Meter / Live Axiom Map / Self-Correction Log / Interrogation Panel), auto-read toggle.

## P1 Backlog
- Snapshot mechanism — checkpoint the agent at any chapter for later side-by-side comparison.
- Concept graph visualization (force-directed) of axioms ↔ chapters.
- Axiom revision history & diff view.
- Model-vs-model comparison overlay (Claude vs GPT vs Gemini reading the same canon).
- Export consciousness as JSON / markdown.
- Resumable batch processing with progress streaming (Server-Sent Events).

## P2 Backlog
- Pluggable corpora (Quran, Bhagavad Gita, Tao Te Ching, etc.).
- "Cross-pollination" mode allowing two agents to converse.
- Public sharing of sessions via slug URL.
EOF
