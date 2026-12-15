import json
from contextlib import contextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.testclient import TestClient

from app import passport_shelf as shelf


def setup_shelf(monkeypatch, enabled):
    app = FastAPI()
    app.include_router(shelf.router)
    rows = {}
    changes = []
    monkeypatch.setattr(shelf, "flag", lambda name: enabled and name == "PASSPORT_ACCOUNT_SHELF_ENABLED")

    def auth(request: Request):
        token = request.cookies.get("__Host-lityfied_clip")
        if token not in {"account-a", "account-b"}:
            raise HTTPException(401, "Sign in first")
        return {"id": token}

    @contextmanager
    def database():
        class Conn:
            def execute(self, sql, args):
                changes.append((sql, args))
                if sql.startswith("SELECT"):
                    return self
                if sql.startswith("DELETE"):
                    rows.pop(tuple(args), None)
                else:
                    rows[tuple(args[:2])] = args[2]
                return self

            def fetchall(self):
                who = changes[-1][1][0]
                return [{"title_id": title, "state": state}
                        for (workspace, title), state in sorted(rows.items()) if workspace == who]
        yield Conn()

    monkeypatch.setattr(shelf, "session", auth)
    monkeypatch.setattr(shelf, "db", database)
    monkeypatch.setenv("PUBLIC_BASE_URL", "https://creator.example.test")
    return TestClient(app, base_url="https://creator.example.test"), rows, changes


def test_default_off_and_no_read_without_valid_session(monkeypatch):
    client, _, changes = setup_shelf(monkeypatch, False)
    assert client.get("/account/passport").status_code == 404
    assert client.get("/v1/account/passport").status_code == 404
    assert not changes
    client, _, changes = setup_shelf(monkeypatch, True)
    assert client.get("/v1/account/passport").status_code == 401
    assert not changes


def test_private_scoped_manual_markers_and_isolated_removal(monkeypatch):
    client, rows, _ = setup_shelf(monkeypatch, True)
    client.cookies.set("__Host-lityfied_clip", "account-a")
    route = "/v1/account/passport"
    headers = {"Origin": "https://creator.example.test"}
    payload = {"title": "archetype-wars", "state": "finished"}
    response = client.put(route, json=payload, headers=headers)
    assert response.json() == {"items": [payload]}
    assert "no-store" in response.headers["cache-control"]
    assert client.get(route).json() == {"items": [payload]}
    client.cookies.set("__Host-lityfied_clip", "account-b")
    assert client.get(route).json() == {"items": []}
    assert client.put(route, json={**payload, "workspace_id": "account-a"}, headers=headers).status_code == 400
    assert client.put(route, json={**payload, "score": 100}, headers=headers).status_code == 400
    assert client.put(route, json={"title": "ghost", "state": "finished"}, headers=headers).status_code == 400
    assert client.put(route, json=payload, headers={"Origin": "https://lityfied.com"}).status_code == 403
    assert client.put(route, content=json.dumps(payload), headers=headers).status_code == 415
    assert client.put(route, json={**payload, "large": "x"*520}, headers=headers).status_code == 413
    assert client.put(route, json={**payload, "state": "remove"}, headers=headers).json() == {"items": []}
    assert rows == {("account-a", "archetype-wars"): "finished"}


def test_private_html_does_not_read_template_until_enabled_and_authenticated(monkeypatch):
    from fastapi import FastAPI, HTTPException
    from fastapi.testclient import TestClient
    from app import passport_shelf as shelf
    app = FastAPI()
    app.include_router(shelf.router)
    client = TestClient(app)
    state = {"enabled": False, "owner": False}
    reads = []
    monkeypatch.setattr(shelf, "flag", lambda key: state["enabled"])
    def session(request):
        if not state["owner"]:
            raise HTTPException(401, "Sign in required")
        return {"id": "synthetic-workspace"}
    monkeypatch.setattr(shelf, "session", session)
    class Template:
        def __init__(self, path):
            assert path == "web/account-passport.html"
        def read_text(self, *, encoding):
            reads.append(encoding)
            return "<h1>Private Passport fixture</h1>"
    monkeypatch.setattr(shelf, "Path", Template)
    url = "/account/passport"
    assert client.get(url).status_code == 404 and not reads
    state["enabled"] = True
    denied = client.get(url)
    assert denied.status_code == 401 and "fixture" not in denied.text and not reads
    assert denied.headers["cache-control"] == "private, no-store"
    state["owner"] = True
    allowed = client.get(url)
    assert allowed.status_code == 200 and "Private Passport fixture" in allowed.text
    assert reads == ["utf-8"]
    assert allowed.headers["referrer-policy"] == "no-referrer"
    assert allowed.headers["x-content-type-options"] == "nosniff"
    assert "frame-ancestors 'none'" in allowed.headers["content-security-policy"]
