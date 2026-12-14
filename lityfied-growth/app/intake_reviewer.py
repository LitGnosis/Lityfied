"""Owner-only review of Lityfied intake. No public integration or dispatch."""
from html import escape
from uuid import UUID

import psycopg
from psycopg.conninfo import conninfo_to_dict
from psycopg.rows import dict_row
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse

from app.clip import session
from app.core import env, flag
from app.launch_admin import admin

router = APIRouter()
OWNER = "litgnosisllc@gmail.com"
EXPECTED_HOST = "ep-rough-mouse-b8bwbwtk.c-14.us-east-1.aws.neon.tech"
VIEW = "lityfied_intake.owner_queue"
TABLE = "lityfied_intake.inquiries"
PRIVATE = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
}


def not_available():
    return HTTPException(503, "Reviewer unavailable", headers=PRIVATE)


def reviewer(request):
    if not flag("LITYFIED_INTAKE_REVIEW_ENABLED"):
        raise HTTPException(404, "Not found", headers=PRIVATE)
    if env("LITYFIED_ADMIN_EMAIL").strip().casefold() != OWNER:
        raise not_available()
    try:
        stable = UUID(env("LITYFIED_INTAKE_REVIEW_OWNER_WORKSPACE_ID").strip())
    except (ValueError, AttributeError, TypeError):
        raise not_available() from None
    try:
        account = admin(session(request))
    except HTTPException as exc:
        status = 401 if exc.status_code == 401 else 403
        raise HTTPException(status, "Reviewer authorization required", headers=PRIVATE) from None
    if (str(account["id"]) != str(stable)
            or str(account.get("owner_email","")).strip().casefold() != OWNER):
        raise HTTPException(403, "Reviewer authorization required", headers=PRIVATE)


def queue(aggregate=False):
    dsn = env("LITYFIED_INTAKE_REVIEW_DATABASE_URL")
    role = env("LITYFIED_INTAKE_REVIEW_DATABASE_ROLE").strip()
    try:
        conf = conninfo_to_dict(dsn)
        if (not role or conf.get("user") != role or conf.get("dbname") != "lityfied"
                or conf.get("host") != EXPECTED_HOST
                or conf.get("hostaddr") or conf.get("service") or conf.get("options")
                or conf.get("port","5432") != "5432"):
            raise not_available()
        with psycopg.connect(dsn, sslmode="verify-full", sslrootcert="system",
                             connect_timeout=4, row_factory=dict_row) as conn:
            conn.execute("SET TRANSACTION READ ONLY")
            conn.execute("SET LOCAL statement_timeout = '3000ms'")
            perms = conn.execute("""SELECT current_database() AS database_name,
                       current_user AS role_name,
                       pg_has_role(current_user, 'lityfied_intake_review', 'MEMBER') AS reviewer,
                       has_table_privilege(current_user, %s, 'SELECT') AS view_read,
                       has_table_privilege(current_user, %s, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') AS base_access,
                       has_table_privilege(current_user, %s, 'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') AS view_write""",
                       (VIEW, TABLE, VIEW)).fetchone()
            if (not perms or perms["database_name"] != "lityfied" or perms["role_name"] != role
                    or not perms["reviewer"] or not perms["view_read"]
                    or perms["base_access"] or perms["view_write"]):
                raise not_available()
            if aggregate:
                counts = conn.execute("""SELECT kind, count(*) AS count
                    FROM lityfied_intake.owner_queue
                    WHERE kind IN ('licensing','wholesale','events','guild')
                    GROUP BY kind""").fetchall()
                by_kind = {row["kind"]: row["count"] for row in counts}
                result = {kind: int(by_kind.get(kind, 0)) for kind in ("licensing", "wholesale", "events", "guild")}
                return {"total": sum(result.values()), "by_kind": result, "window_days": 30}
            rows = conn.execute("""SELECT received_at,reference,kind,email,organization,country,details
                                    FROM lityfied_intake.owner_queue
                                    ORDER BY received_at DESC, reference DESC LIMIT 40""").fetchall()
            return [{**row, "received_at": row["received_at"].isoformat()} for row in rows]
    except HTTPException:
        raise
    except Exception:
        # Do not expose or log applicant details, connection strings or DB errors.
        raise not_available() from None


def accepts_html(value):
    for offer in value.split(","):
        media, *params = offer.split(";")
        if media.strip().lower() != "text/html":
            continue
        try:
            if all(0 < float(part.split("=", 1)[1].strip()) <= 1 for part in params
                   if part.strip().lower().startswith("q=")):
                return True
        except (IndexError, ValueError):
            continue
    return False


def review_html(items):
    fields = (("Received (UTC)", "received_at"), ("Reference", "reference"),
              ("Kind", "kind"), ("Email", "email"), ("Organization", "organization"),
              ("Country", "country"), ("Details", "details"))
    def value(item, key):
        raw = item.get(key)
        return escape(str(raw) if raw is not None else "", quote=True)
    cards = "".join(
        "<article><h2>Inquiry " + str(index) + "</h2><dl>" +
        "".join("<dt>" + label + "</dt><dd>" + value(item, key) + "</dd>" for label, key in fields) +
        "</dl></article>" for index, item in enumerate(items, 1))
    return ('<!doctype html><html lang="en"><head><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width,initial-scale=1">'
            '<title>Private Lityfied inquiry queue</title></head><body><main>'
            '<h1>Private Lityfied inquiry queue</h1>'
            '<p>Owner only. Read-only view of the latest 40 eligible inquiries received within 30 days.</p>'
            + (cards or '<p>No eligible inquiries.</p>') + '</main></body></html>')


@router.get("/v1/intake-review/queue")
def review_queue(request: Request):
    reviewer(request)
    items = queue()
    headers = {**PRIVATE, "Vary": "Accept"}
    if accepts_html(request.headers.get("accept", "")):
        headers["Content-Security-Policy"] = "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
        return HTMLResponse(review_html(items), headers=headers)
    return JSONResponse({"items": items}, headers=headers)


@router.get("/v1/intake-review/counts")
def review_counts(request: Request):
    reviewer(request)
    return JSONResponse(queue(aggregate=True), headers=PRIVATE)
