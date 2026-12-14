"""Opt-in real Postgres test; isolated temporary schema, never a production connection."""
from contextlib import contextmanager
import os
from pathlib import Path
from urllib.parse import urlsplit
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
import psycopg
from psycopg import sql
from psycopg.rows import dict_row
import pytest

from app import clip, passport_shelf


@pytest.mark.skipif(not os.getenv("PASSPORT_TEST_DB_URL"), reason="Dedicated test Postgres not configured")
def test_real_cookie_lookup_two_isolated_accounts_and_second_device(monkeypatch):
    url = os.environ["PASSPORT_TEST_DB_URL"]
    parsed = urlsplit(url)
    if (parsed.scheme not in {"postgres", "postgresql"} or parsed.query or parsed.fragment
            or parsed.hostname not in {"localhost", "127.0.0.1", "::1"} or parsed.path != "/lityfied_test"):
        pytest.fail("Passport integration tests require local-only lityfied_test database")
    schema = "passport_isolated_" + uuid4().hex
    ident = sql.Identifier(schema)
    ids = [uuid4(), uuid4()]
    tokens = ["passport-test-" + uuid4().hex for _ in range(4)]
    monkeypatch.setenv("TOKEN_PEPPER", "unrelated-test-only-pepper-passport-shelf-20261214")
    def digest(token):
        return clip.digest("clip-session:" + token)

    @contextmanager
    def testdb():
        with psycopg.connect(url, row_factory=dict_row) as conn:
            conn.execute(sql.SQL("SET LOCAL search_path TO {}").format(ident))
            yield conn

    with psycopg.connect(url, autocommit=True) as admin:
        encoding = admin.execute("SHOW server_encoding").fetchone()[0]
        if isinstance(encoding, bytes):
            encoding = encoding.decode("ascii")
        if encoding.upper().replace("-", "") != "UTF8":
            pytest.fail("Initialize the isolated test database with UTF8 (e.g. initdb --encoding=UTF8); SQL_ASCII is unsupported")
        admin.execute(sql.SQL("CREATE SCHEMA {}").format(ident))
    try:
        with testdb() as conn:
            conn.execute("CREATE TABLE workspaces(id uuid PRIMARY KEY)")
            conn.execute("""CREATE TABLE clip_sessions (
                digest text PRIMARY KEY,
                workspace_id uuid NOT NULL REFERENCES workspaces(id),
                expires_at timestamptz NOT NULL)""")
            mig = Path(__file__).resolve().parents[1] / "sql" / "20261214_passport_private_shelf.sql"
            conn.execute(mig.read_text())
            for i in range(2):
                conn.execute("INSERT INTO workspaces(id) VALUES(%s)", (ids[i],))
                conn.execute(
                    "INSERT INTO clip_sessions VALUES(%s,%s,now()+interval '5 minutes')",
                    (digest(tokens[i]), ids[i]),
                )
            conn.execute(
                "INSERT INTO clip_sessions VALUES(%s,%s,now()-interval '5 minutes')",
                (digest(tokens[2]), ids[0]),
            )
            conn.execute(
                "INSERT INTO clip_sessions VALUES(%s,%s,now()+interval '5 minutes')",
                (digest(tokens[3]), ids[0]),
            )
        monkeypatch.setenv("PUBLIC_BASE_URL", "https://creator.example.test")
        monkeypatch.setenv("PASSPORT_ACCOUNT_SHELF_ENABLED", "true")
        monkeypatch.setattr(clip, "db", testdb)
        monkeypatch.setattr(passport_shelf, "db", testdb)
        app = FastAPI()
        app.include_router(passport_shelf.router)
        base = "https://creator.example.test"
        headers = {"Origin": base}
        route = "/v1/account/passport"
        a, second_device, b, expired, anonymous = [TestClient(app, base_url=base) for _ in range(5)]
        for client, index in ((a, 0), (second_device, 3), (b, 1), (expired, 2)):
            client.cookies.set(clip.COOKIE, tokens[index])
        assert anonymous.get(route).status_code == 401
        assert expired.get(route).status_code == 401
        item = {"title": "lantern-signal", "state": "started"}
        assert a.put(route, json=item, headers=headers).json() == {"items": [item]}
        assert second_device.get(route).json() == {"items": [item]}
        assert b.get(route).json() == {"items": []}
        assert b.put(route, json={**item, "workspace_id": str(ids[0])}, headers=headers).status_code == 400
        assert b.put(route, json={**item, "xp": 999}, headers=headers).status_code == 400
        assert b.put(route, json=item, headers={"Origin": "https://other.example.test"}).status_code == 403
        assert b.put(route, json={**item, "state": "remove"}, headers=headers).json() == {"items": []}
        assert a.get(route).json() == {"items": [item]}
        assert second_device.put(route, json={**item, "state": "remove"}, headers=headers).json() == {"items": []}
        assert a.get(route).json() == {"items": []}
        assert a.put(route, json=item, headers=headers).json() == {"items": [item]}
        export = second_device.get(route + "/export")
        assert export.json() == {"scope": "manual-passport-shelf", "items": [item]}
        assert "attachment" in export.headers["content-disposition"] and "no-store" in export.headers["cache-control"]
        assert anonymous.get(route + "/export").status_code == 401
        assert expired.get(route + "/export").status_code == 401
        assert b.get(route + "/export").json()["items"] == []
        assert a.delete(route, headers={**headers, "Content-Type": "application/json"}).status_code == 400
        confirmation = {**headers, "Content-Type": "application/json", "X-Passport-Delete": "manual-shelf"}
        assert a.delete(route, headers={**confirmation, "Origin": "https://wrong.example.test"}).status_code == 403
        assert anonymous.delete(route, headers=confirmation).status_code == 401
        assert a.get(route).json()["items"] == [item]
        assert second_device.delete(route, headers=confirmation).json()["items"] == []
        assert a.get(route).json()["items"] == []
        assert a.delete(route, headers=confirmation).status_code == 200
        # Erasure integration: the account deletion transaction must remove the
        # workspace after revoking its sessions. The actual migration cascades
        # only that workspace's shelf, never another workspace's shelf.
        assert a.put(route, json=item, headers=headers).json() == {"items": [item]}
        second_item = {"title": "archetype-wars", "state": "saved"}
        assert b.put(route, json=second_item, headers=headers).json() == {"items": [second_item]}
        with testdb() as conn:
            conn.execute("DELETE FROM clip_sessions WHERE workspace_id=%s", (ids[0],))
            conn.execute("DELETE FROM workspaces WHERE id=%s", (ids[0],))
            assert conn.execute("SELECT count(*) AS n FROM passport_private_shelf WHERE workspace_id=%s", (ids[0],)).fetchone()["n"] == 0
        assert a.get(route).status_code == 401
        assert second_device.get(route).status_code == 401
        assert b.get(route).json() == {"items": [second_item]}
    finally:
        with psycopg.connect(url, autocommit=True) as admin:
            admin.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(ident))
