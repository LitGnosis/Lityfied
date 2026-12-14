from uuid import uuid4
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from app import intake_reviewer as review


def test_gate_requires_exact_verified_owner_and_workspace_before_queue(monkeypatch):
    service = FastAPI()
    service.include_router(review.router)
    client = TestClient(service, base_url="https://creator.example.test")
    url = "/v1/intake-review/queue"
    stable, other = uuid4(), uuid4()
    state = {"off": True}
    calls = []
    monkeypatch.setattr(review, "flag", lambda key: not state["off"])
    monkeypatch.setenv("LITYFIED_ADMIN_EMAIL", review.OWNER)
    monkeypatch.setenv("LITYFIED_INTAKE_REVIEW_OWNER_WORKSPACE_ID", str(stable))
    def session(req):
        if "workspace" not in state:
            raise HTTPException(401, "nonpublic authentication detail")
        return {"id": state["workspace"], "owner_email": state.get("email", review.OWNER)}
    def admin(account):
        if not state.get("verified_clip_account"):
            raise HTTPException(403, "nonpublic account detail")
        return account
    monkeypatch.setattr(review, "session", session)
    monkeypatch.setattr(review, "admin", admin)
    monkeypatch.setattr(review, "queue", lambda: calls.append("query") or [{"reference": "synthetic"}])

    assert client.get(url).status_code == 404
    state["off"] = False
    anon = client.get(url, headers={"X-Owner-Email": review.OWNER, "X-Workspace": str(stable)})
    assert anon.status_code == 401 and "nonpublic" not in anon.text
    state.update(workspace=stable, verified_clip_account=False)
    assert client.get(url).status_code == 403
    state.update(workspace=other, verified_clip_account=True)
    assert client.get(url).status_code == 403
    state.update(workspace=stable, email="other@example.test")
    assert client.get(url).status_code == 403
    assert not calls
    state["email"] = review.OWNER
    allowed = client.get(url)
    assert allowed.json() == {"items": [{"reference": "synthetic"}]} and calls == ["query"]
    assert "no-store" in allowed.headers["cache-control"]
    assert "noindex" in allowed.headers["x-robots-tag"]

def test_queue_fails_closed_without_readonly_role_and_masks_connector_errors(monkeypatch):
    from contextlib import contextmanager
    from datetime import datetime, timezone
    import pytest
    monkeypatch.setenv("LITYFIED_INTAKE_REVIEW_DATABASE_ROLE", "only_review")
    monkeypatch.setenv("LITYFIED_INTAKE_REVIEW_DATABASE_URL", "configured-not-logged")
    conf = {"user":"only_review","dbname":"lityfied","host":review.EXPECTED_HOST}
    monkeypatch.setattr(review, "conninfo_to_dict", lambda dsn: conf)
    allowed = {"database_name":"lityfied","role_name":"only_review","reviewer":True,
               "view_read":True,"base_access":False,"view_write":False}
    calls = []
    rows = [{"received_at": datetime(2026, 12, 14, tzinfo=timezone.utc), "reference":"fixture"}]
    @contextmanager
    def connect(*args, **kwargs):
        assert kwargs["sslmode"] == "verify-full"
        class Connection:
            def execute(self, statement, params=None):
                calls.append(statement)
                return self
            def fetchone(self):
                return allowed
            def fetchall(self):
                return rows
        yield Connection()
    monkeypatch.setattr(review.psycopg, "connect", connect)
    assert review.queue() == [{"received_at":"2026-12-14T00:00:00+00:00","reference":"fixture"}]
    assert calls[0] == "SET TRANSACTION READ ONLY"
    assert any("ORDER BY received_at DESC, reference DESC LIMIT 40" in i for i in calls)
    calls.clear()
    allowed["base_access"] = True
    with pytest.raises(HTTPException) as denied:
        review.queue()
    assert denied.value.status_code == 503
    assert not any("FROM lityfied_intake.owner_queue" in i for i in calls)
    conf["host"] = "different.neon.tech"
    calls.clear()
    with pytest.raises(HTTPException) as host_failure:
        review.queue()
    assert host_failure.value.status_code == 503 and not calls

    conf["host"] = review.EXPECTED_HOST
    def broken(*args, **kwargs):
        raise RuntimeError("sensitive-connector-detail")
    monkeypatch.setattr(review.psycopg, "connect", broken)
    with pytest.raises(HTTPException) as unavailable:
        review.queue()
    assert unavailable.value.detail == "Reviewer unavailable"


def test_html_queue_is_private_escaped_and_negotiated(monkeypatch):
    service = FastAPI()
    service.include_router(review.router)
    client = TestClient(service)
    url = "/v1/intake-review/queue"
    workspace = uuid4()
    constructed = []
    value = '<img src="https://example.test/beacon" onerror="alert(1)"> & private'
    state = {"enabled": False, "allowed": False}
    monkeypatch.setattr(review, "flag", lambda key: state["enabled"])
    monkeypatch.setenv("LITYFIED_ADMIN_EMAIL", review.OWNER)
    monkeypatch.setenv("LITYFIED_INTAKE_REVIEW_OWNER_WORKSPACE_ID", str(workspace))
    monkeypatch.setattr(review, "session", lambda request: {"id": workspace, "owner_email": review.OWNER})

    def admin(account):
        if not state["allowed"]:
            raise HTTPException(403, "owner verification required")
        return account
    monkeypatch.setattr(review, "admin", admin)
    monkeypatch.setattr(review, "queue", lambda: constructed.append(True) or [{"details": value}])
    header = {"Accept": "text/html"}
    off = client.get(url, headers=header)
    assert off.status_code == 404 and value not in off.text and not constructed
    state["enabled"] = True
    rejected = client.get(url, headers=header)
    assert rejected.status_code == 403 and value not in rejected.text and not constructed
    state["allowed"] = True
    rendered = client.get(url, headers=header)
    assert rendered.status_code == 200 and "text/html" in rendered.headers["content-type"]
    assert "no-store" in rendered.headers["cache-control"] and rendered.headers["vary"] == "Accept"
    assert "default-src 'none'" in rendered.headers["content-security-policy"]
    assert "<img" not in rendered.text and "&lt;img" in rendered.text and "&quot;" in rendered.text
    assert "&amp; private" in rendered.text and constructed == [True]
    assert client.get(url).json() == {"items": [{"details": value}]}
    assert client.get(url, headers={"Accept": "text/html;q=0"}).json()["items"]


def test_counts_stay_private_and_do_not_serialize_applicant_rows(monkeypatch):
    service = FastAPI()
    service.include_router(review.router)
    client = TestClient(service)
    calls = []
    def deny(request):
        raise HTTPException(404, "Not found", headers=review.PRIVATE)
    monkeypatch.setattr(review, "reviewer", deny)
    expected = {"total": 2, "by_kind": {"guild": 2, "wholesale": 0, "licensing": 0, "events": 0}, "window_days": 30}
    monkeypatch.setattr(review, "queue", lambda aggregate=False: calls.append(aggregate) or expected)
    url = "/v1/intake-review/counts"
    assert client.get(url).status_code == 404 and calls == []
    monkeypatch.setattr(review, "reviewer", lambda request: None)
    result = client.get(url)
    assert result.json() == expected and calls == [True]
    assert "no-store" in result.headers["cache-control"] and "noindex" in result.headers["x-robots-tag"]
    assert not any(k in result.text for k in ("email", "details", "reference"))

def test_counts_use_the_review_view_and_fixed_adult_kinds(monkeypatch):
    from contextlib import contextmanager
    monkeypatch.setenv("LITYFIED_INTAKE_REVIEW_DATABASE_ROLE", "test_reader")
    monkeypatch.setenv("LITYFIED_INTAKE_REVIEW_DATABASE_URL", "test_dsn")
    monkeypatch.setattr(review, "conninfo_to_dict", lambda dsn: {"user":"test_reader","dbname":"lityfied","host":review.EXPECTED_HOST})
    queries = []
    @contextmanager
    def connect(*args, **kwargs):
        class Conn:
            def execute(self, query, params=None):
                queries.append(query)
                return self
            def fetchone(self):
                return {"database_name":"lityfied","role_name":"test_reader","reviewer":True,
                        "view_read":True,"base_access":False,"view_write":False}
            def fetchall(self):
                return [{"kind":"events","count":4}, {"kind":"unexpected","count":19}]
        yield Conn()
    monkeypatch.setattr(review.psycopg, "connect", connect)
    got = review.queue(aggregate=True)
    assert got["total"] == 4 and got["by_kind"]["events"] == 4 and got["by_kind"]["wholesale"] == 0
    assert queries[0] == "SET TRANSACTION READ ONLY"
    assert 'FROM lityfied_intake.owner_queue' in queries[-1] and 'GROUP BY kind' in queries[-1]
    assert 'email' not in queries[-1] and 'details' not in queries[-1]
