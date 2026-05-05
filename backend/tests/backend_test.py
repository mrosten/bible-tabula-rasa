"""Backend tests for Path-Dependent Tabula Rasa app."""
import os
import time
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://genesis-ontology.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"
CHEAP_MODEL = "gemini-3-flash-preview"


@pytest.fixture(scope="module")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


# ---------- Core meta endpoints ----------
def test_root(session):
    r = session.get(f"{API}/")
    assert r.status_code == 200
    data = r.json()
    assert data["total_chapters"] == 1189


def test_models(session):
    r = session.get(f"{API}/models")
    assert r.status_code == 200
    ids = {m["id"] for m in r.json()["models"]}
    assert ids == {"claude-sonnet-4-5-20250929", "gpt-5.2", "gemini-3-flash-preview"}


def test_bible_structure(session):
    r = session.get(f"{API}/bible/structure")
    assert r.status_code == 200
    data = r.json()
    assert len(data["books"]) == 66
    assert sum(b["chapters"] for b in data["books"]) == 1189
    assert data["total_chapters"] == 1189


def test_bible_chapter_genesis_1(session):
    r = session.get(f"{API}/bible/chapter/Genesis/1")
    assert r.status_code == 200
    d = r.json()
    assert "text" in d and len(d["text"]) > 100
    assert isinstance(d["verses"], list) and len(d["verses"]) > 0
    # 2nd call should be cached (fast)
    t = time.time()
    r2 = session.get(f"{API}/bible/chapter/Genesis/1")
    assert r2.status_code == 200
    assert time.time() - t < 5


# ---------- Session CRUD ----------
def test_create_session_unknown_model_rejected(session):
    r = session.post(f"{API}/sessions", json={"name": "TEST_bad", "model": "no-such-model"})
    assert r.status_code == 400


@pytest.fixture(scope="module")
def created_session(session):
    r = session.post(f"{API}/sessions", json={"name": "TEST_pytest_agent", "model": CHEAP_MODEL})
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["name"] == "TEST_pytest_agent"
    assert data["model"] == CHEAP_MODEL
    assert data["chapters_processed"] == 0
    yield data
    # teardown
    session.delete(f"{API}/sessions/{data['id']}")


def test_list_sessions_sorted(session, created_session):
    r = session.get(f"{API}/sessions")
    assert r.status_code == 200
    rows = r.json()
    assert any(s["id"] == created_session["id"] for s in rows)
    # sorted desc by created_at
    times = [s["created_at"] for s in rows]
    assert times == sorted(times, reverse=True)


def test_get_session_not_found(session):
    r = session.get(f"{API}/sessions/does-not-exist-123")
    assert r.status_code == 404


def test_get_session_detail_initial(session, created_session):
    r = session.get(f"{API}/sessions/{created_session['id']}")
    assert r.status_code == 200
    d = r.json()
    assert d["session"]["id"] == created_session["id"]
    assert d["axioms"] == []
    assert d["log"] == []
    assert d["chapters"] == []


# ---------- LLM flow (real, 1 chapter only) ----------
def test_process_next_and_persist(session, created_session):
    sid = created_session["id"]
    r = session.post(f"{API}/sessions/{sid}/process-next", timeout=90)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["chapter_ref"] == "Genesis 1"
    assert d["chapters_processed"] == 1
    assert d["total_chapters"] == 1189
    assert isinstance(d["new_axioms"], list)
    assert isinstance(d["log_entries"], list) and len(d["log_entries"]) >= 1
    # Verify persistence
    r2 = session.get(f"{API}/sessions/{sid}")
    detail = r2.json()
    assert detail["session"]["chapters_processed"] == 1
    assert len(detail["chapters"]) == 1
    assert len(detail["log"]) >= 1


def test_query_agent(session, created_session):
    sid = created_session["id"]
    r = session.post(f"{API}/sessions/{sid}/query",
                     json={"question": "What have you learned so far?"}, timeout=90)
    assert r.status_code == 200, r.text
    d = r.json()
    assert isinstance(d["answer"], str) and len(d["answer"]) > 0
    assert d["question"] == "What have you learned so far?"


def test_list_queries(session, created_session):
    sid = created_session["id"]
    r = session.get(f"{API}/sessions/{sid}/queries")
    assert r.status_code == 200
    rows = r.json()
    assert len(rows) >= 1
    assert "answer" in rows[0] and "question" in rows[0]


def test_delete_session(session):
    # Separate session for delete verification
    cr = session.post(f"{API}/sessions", json={"name": "TEST_del", "model": CHEAP_MODEL})
    sid = cr.json()["id"]
    dr = session.delete(f"{API}/sessions/{sid}")
    assert dr.status_code == 200
    gr = session.get(f"{API}/sessions/{sid}")
    assert gr.status_code == 404
