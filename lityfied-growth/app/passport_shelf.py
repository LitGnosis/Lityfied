"""Optional, private manual shelf on the existing Creator Lab account origin."""
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse
from pydantic import BaseModel, ConfigDict, ValidationError

from app.clip import require_origin, session
from app.core import db, flag

router = APIRouter()
PRIVATE = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
}
Title = Literal["archetype-wars", "lantern-signal", "perception-lab"]
State = Literal["saved", "started", "finished", "remove"]


class ShelfChange(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    title: Title
    state: State


def enabled():
    if not flag("PASSPORT_ACCOUNT_SHELF_ENABLED"):
        raise HTTPException(404, "Not found", headers=PRIVATE)


def owner(request):
    try:
        return session(request)["id"]
    except HTTPException as exc:
        raise HTTPException(exc.status_code, exc.detail, headers=PRIVATE) from None


def own_shelf(dbconn, workspace_id):
    rows = dbconn.execute(
        """SELECT title_id, state FROM passport_private_shelf
           WHERE workspace_id=%s ORDER BY title_id""",
        (workspace_id,),
    ).fetchall()
    return [{"title": row["title_id"], "state": row["state"]} for row in rows]


@router.get("/account/passport", response_class=HTMLResponse)
def passport_page(request: Request):
    enabled()
    owner(request)
    return HTMLResponse(Path("templates/account-passport.html").read_text(encoding="utf-8"), headers={
        **PRIVATE,
        "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    })


@router.get("/v1/account/passport")
def load_shelf(request: Request):
    enabled()
    workspace_id = owner(request)
    with db() as conn:
        return JSONResponse({"items": own_shelf(conn, workspace_id)}, headers=PRIVATE)


@router.put("/v1/account/passport")
async def change_shelf(request: Request):
    enabled()
    try:
        require_origin(request)
    except HTTPException as exc:
        raise HTTPException(exc.status_code, exc.detail, headers=PRIVATE) from None
    workspace_id = owner(request)
    pieces = bytearray()
    async for part in request.stream():
        if len(pieces) + len(part) > 512:
            raise HTTPException(413, "Request too large", headers=PRIVATE)
        pieces.extend(part)
    try:
        body = ShelfChange.model_validate_json(bytes(pieces))
    except ValidationError:
        raise HTTPException(400, "Invalid shelf request", headers=PRIVATE) from None
    with db() as conn:
        if body.state == "remove":
            conn.execute("DELETE FROM passport_private_shelf WHERE workspace_id=%s AND title_id=%s",
                         (workspace_id, body.title))
        else:
            conn.execute(
                """INSERT INTO passport_private_shelf(workspace_id,title_id,state)
                   VALUES(%s,%s,%s) ON CONFLICT(workspace_id,title_id)
                   DO UPDATE SET state=EXCLUDED.state""",
                (workspace_id, body.title, body.state),
            )
        return JSONResponse({"items": own_shelf(conn, workspace_id)}, headers=PRIVATE)


@router.get("/v1/account/passport/export")
def export_passport(request: Request):
    enabled()
    workspace_id = owner(request)
    with db() as conn:
        return JSONResponse({"scope": "manual-passport-shelf", "items": own_shelf(conn, workspace_id)},
                            headers={**PRIVATE, "Content-Disposition": 'attachment; filename="passport-shelf.json"'})


@router.delete("/v1/account/passport")
def erase_passport(request: Request):
    enabled()
    try:
        require_origin(request)
    except HTTPException as exc:
        raise HTTPException(exc.status_code, exc.detail, headers=PRIVATE) from None
    workspace_id = owner(request)
    if request.headers.get("X-Passport-Delete") != "manual-shelf":
        raise HTTPException(400, "Explicit shelf deletion confirmation required", headers=PRIVATE)
    with db() as conn:
        conn.execute("DELETE FROM passport_private_shelf WHERE workspace_id=%s", (workspace_id,))
    return JSONResponse({"scope": "manual-passport-shelf", "items": []}, headers=PRIVATE)


# Answer order matches the first-party Chronicles Archive Mission (four scenes).
# This evaluates a submitted answer sequence; it is not proof of human play.
_ARCHIVE_CORRECT = (0, 1, 2, 1)


@router.post("/v1/account/passport/archive-mission/evaluate")
async def evaluate_archive_mission(request: Request):
    enabled()
    if not flag("PASSPORT_ARCHIVE_EVALUATION_ENABLED"):
        raise HTTPException(404, "Not found", headers=PRIVATE)
    try:
        require_origin(request)
    except HTTPException as exc:
        raise HTTPException(exc.status_code, exc.detail, headers=PRIVATE) from None
    owner(request)
    pieces = bytearray()
    async for part in request.stream():
        if len(pieces) + len(part) > 128:
            raise HTTPException(413, "Request too large", headers=PRIVATE)
        pieces.extend(part)
    try:
        import json
        data = json.loads(bytes(pieces))
    except (ValueError, UnicodeError):
        raise HTTPException(400, "Invalid mission answers", headers=PRIVATE) from None
    answers = data.get("answers") if type(data) is dict and set(data) == {"answers"} else None
    if type(answers) is not list or len(answers) != 4 or any(type(n) is not int or n not in (0, 1, 2) for n in answers):
        raise HTTPException(400, "Invalid mission answers", headers=PRIVATE)
    points = sum(a == b for a, b in zip(answers, _ARCHIVE_CORRECT))
    return JSONResponse({
        "mission": "archive-mission-v1", "clues": points, "total": 4,
        "ending": "open-door" if points == 4 else "unfinished-archive",
        "progress_saved": False,
    }, headers=PRIVATE)
