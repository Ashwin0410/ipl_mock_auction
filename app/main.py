import asyncio, time, json, os, io, zipfile
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Request
from fastapi.responses import HTMLResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from app.engine import Auction
from app import storage

TEAM_CODES = {"CSK-287": "CSK", "MI-828": "MI", "RCB-743": "RCB", "KKR-669": "KKR", "RR-272": "RR", "SRH-471": "SRH", "PBKS-746": "PBKS", "DC-175": "DC", "LSG-750": "LSG", "GT-908": "GT"}
ADMIN_CODE = "HOST-WKU9JMMW"
SPEEDS = {"normal": (6, 30, 15, 15), "fast": (4, 12, 8, 8)}
pace = {"mode": "normal"}

app = FastAPI()
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")

auction = Auction(storage.DATA_DIR)
snap = storage.load_snapshot()
if snap:
    auction.restore(snap)

roster = storage.load_roster()
timer = {"phase": None, "deadline": None, "gen": 0}
sockets = []

def bump_gen():
    timer["gen"] += 1
    timer["phase"] = None
    timer["deadline"] = None
    return timer["gen"]

async def broadcast():
    payload = json.dumps({"state": auction.public_state(),
                          "timer": {"phase": timer["phase"], "deadline": timer["deadline"], "pace": pace["mode"]},
                          "now": time.time()})
    dead = []
    for ws in sockets:
        try:
            await ws.send_text(payload)
        except Exception:
            dead.append(ws)
    for ws in dead:
        if ws in sockets:
            sockets.remove(ws)

def persist(event):
    storage.log_event(event, auction.lot)
    storage.save_snapshot(auction.snapshot())

async def watch(gen):
    INACTIVITY, DECISION, WINDOW, CALLING = SPEEDS[pace["mode"]]
    await asyncio.sleep(INACTIVITY)
    if gen != timer["gen"] or not auction.lot or auction.lot["status"] != "open" or auction.paused:
        return
    if not auction.lot["leader"]:
        timer["phase"] = "calling"
        timer["deadline"] = time.time() + CALLING
        persist({"type": "calling_start"})
        await broadcast()
        await asyncio.sleep(CALLING)
        if gen != timer["gen"] or not auction.lot or auction.lot["leader"] or auction.paused:
            return
        timer["phase"] = "nobid"
        timer["deadline"] = None
        persist({"type": "nobid_ready"})
        await broadcast()
        return
    auction.lot["status"] = "decision"
    timer["phase"] = "decision"
    timer["deadline"] = time.time() + DECISION
    persist({"type": "decision_start"})
    await broadcast()
    await asyncio.sleep(DECISION)
    if gen != timer["gen"]:
        return
    auction.lot["status"] = "window"
    timer["phase"] = "window"
    timer["deadline"] = time.time() + WINDOW
    persist({"type": "window_start"})
    await broadcast()
    await asyncio.sleep(WINDOW)
    if gen != timer["gen"]:
        return
    timer["phase"] = "hammer"
    timer["deadline"] = None
    persist({"type": "hammer_ready"})
    await broadcast()

def restart_watch():
    gen = bump_gen()
    asyncio.create_task(watch(gen))

@app.get("/", response_class=HTMLResponse)
def home_page(request: Request):
    return templates.TemplateResponse(request, "home.html")

@app.get("/join", response_class=HTMLResponse)
def join_page(request: Request):
    return templates.TemplateResponse(request, "join.html")

@app.get("/how", response_class=HTMLResponse)
def how_page(request: Request):
    return templates.TemplateResponse(request, "how.html")

@app.get("/about", response_class=HTMLResponse)
def about_page(request: Request):
    return templates.TemplateResponse(request, "about.html")

@app.post("/api/join")
async def join(body: dict):
    code = body.get("code", "").strip().upper()
    if code == ADMIN_CODE:
        return {"role": "admin", "url": f"/admin/{code}"}
    if code in TEAM_CODES:
        return {"role": "team", "team": TEAM_CODES[code], "url": f"/team/{code}"}
    return JSONResponse({"error": "invalid code"}, status_code=401)

@app.get("/team/{code}", response_class=HTMLResponse)
def team_page(request: Request, code: str):
    team = TEAM_CODES.get(code.upper())
    if not team:
        return HTMLResponse("invalid code", status_code=401)
    return templates.TemplateResponse(request, "team.html", {"team": team, "code": code.upper(), "owner": roster.get(team, "")})

@app.get("/admin/{code}", response_class=HTMLResponse)
def admin_page(request: Request, code: str):
    if code.upper() != ADMIN_CODE:
        return HTMLResponse("invalid code", status_code=401)
    return templates.TemplateResponse(request, "admin.html", {"code": ADMIN_CODE})

@app.get("/stage", response_class=HTMLResponse)
def stage_page(request: Request):
    return templates.TemplateResponse(request, "stage.html")

@app.post("/api/register")
async def register(body: dict):
    code = TEAM_CODES.get(body.get("code", "").upper())
    if not code:
        return JSONResponse({"error": "invalid code"}, status_code=401)
    name = str(body.get("name", "")).strip()[:60]
    if not name:
        return JSONResponse({"error": "name required"}, status_code=400)
    roster[code] = name
    storage.save_roster(roster)
    storage.log_event({"type": "registered", "team": code})
    return {"ok": True}

@app.get("/api/roster/{code}")
def roster_ep(code: str):
    if code.upper() != ADMIN_CODE:
        return JSONResponse({"error": "not admin"}, status_code=401)
    return roster

@app.get("/api/backup/{code}")
def backup(code: str):
    if code.upper() != ADMIN_CODE:
        return JSONResponse({"error": "not admin"}, status_code=401)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for p in [storage.EVENTS, storage.SNAP_DIR + "/latest.json", storage.ROSTER,
                  storage.dpath("teams.json"), storage.dpath("squads.json")]:
            if os.path.exists(p):
                z.write(p)
    stamp = time.strftime("%Y%m%d-%H%M%S")
    return Response(buf.getvalue(), media_type="application/zip",
                    headers={"Content-Disposition": f"attachment; filename=auction-backup-{stamp}.zip"})

@app.get("/api/players")
def players():
    return list(auction.players.values())

@app.get("/api/queue")
def queue():
    return {"requests": auction.request_queue(), "unsold": auction.unsold}

@app.post("/api/bid")
async def bid(body: dict):
    code = TEAM_CODES.get(body.get("code", "").upper())
    if not code:
        return JSONResponse({"error": "invalid code"}, status_code=401)
    event, why = auction.bid(code)
    if not event:
        storage.log_event({"type": "bid_rejected", "team": code, "reason": why}, auction.lot)
        return JSONResponse({"error": why}, status_code=400)
    persist(event)
    restart_watch()
    await broadcast()
    return {"ok": True, "price": event["price"]}

@app.post("/api/leave")
async def leave(body: dict):
    code = TEAM_CODES.get(body.get("code", "").upper())
    if not code:
        return JSONResponse({"error": "invalid code"}, status_code=401)
    event, why = auction.leave(code)
    if not event:
        storage.log_event({"type": "leave_rejected", "team": code, "reason": why}, auction.lot)
        return JSONResponse({"error": why}, status_code=400)
    persist(event)
    await broadcast()
    return {"ok": True}

@app.post("/api/requests")
async def requests_ep(body: dict):
    code = TEAM_CODES.get(body.get("code", "").upper())
    if not code:
        return JSONResponse({"error": "invalid code"}, status_code=401)
    event = auction.add_request(code, body.get("player_ids", []))
    persist(event)
    return {"ok": True, "count": event["count"]}

@app.post("/api/action")
async def action(body: dict):
    if body.get("code", "").upper() != ADMIN_CODE:
        return JSONResponse({"error": "not admin"}, status_code=401)
    act = body.get("action")
    event, why = None, "unknown action"
    if act == "open":
        event, why = auction.open_lot(int(body["player_id"])), "ok"
        restart_watch()
    elif act == "sold":
        event, why = auction.mark_sold()
        bump_gen()
    elif act == "unsold":
        event, why = auction.mark_unsold()
        bump_gen()
    elif act == "undo":
        event, why = auction.undo_bid()
        restart_watch()
    elif act == "reauction":
        event, why = auction.re_auction()
        restart_watch()
    elif act == "pause":
        auction.paused = True
        bump_gen()
        event, why = {"type": "pause"}, "ok"
    elif act == "resume":
        auction.paused = False
        restart_watch()
        event, why = {"type": "resume"}, "ok"
    elif act == "pace":
        mode = body.get("mode", "normal")
        if mode in SPEEDS:
            pace["mode"] = mode
            event, why = {"type": "pace", "mode": mode}, "ok"
    elif act == "set_purse":
        t = auction.teams.get(body.get("team", ""))
        if t:
            t["purse_lakh"] = int(body["purse_lakh"])
            storage.save_team_data(auction)
            event, why = {"type": "set_purse", "team": t["code"], "purse_lakh": t["purse_lakh"]}, "ok"
    elif act == "squad_remove":
        event, why = auction.squad_remove(body.get("team", ""), body.get("name", ""))
        if event:
            storage.save_team_data(auction)
    elif act == "squad_move":
        event, why = auction.squad_move(body.get("team", ""), body.get("name", ""), body.get("to", ""))
        if event:
            storage.save_team_data(auction)
    elif act == "squad_add":
        event, why = auction.squad_add(body.get("team", ""), str(body.get("name", "")).strip()[:60],
                                       body.get("role", ""), body.get("overseas", False))
        if event:
            storage.save_team_data(auction)
    elif act == "squad_role":
        event, why = auction.squad_role(body.get("team", ""), body.get("name", ""), body.get("role", ""))
        if event:
            storage.save_team_data(auction)
    if not event:
        return JSONResponse({"error": why}, status_code=400)
    persist(event)
    await broadcast()
    return {"ok": True}

@app.websocket("/ws")
async def ws_endpoint(ws: WebSocket):
    await ws.accept()
    sockets.append(ws)
    who = None
    await ws.send_text(json.dumps({"state": auction.public_state(),
                                   "timer": {"phase": timer["phase"], "deadline": timer["deadline"], "pace": pace["mode"]},
                                   "now": time.time()}))
    try:
        while True:
            msg = await ws.receive_text()
            try:
                data = json.loads(msg)
            except ValueError:
                continue
            code = data.get("hello", "")
            team = TEAM_CODES.get(str(code).upper())
            if team and who is None:
                who = team
                storage.log_event({"type": "team_connected", "team": who}, auction.lot)
    except WebSocketDisconnect:
        if ws in sockets:
            sockets.remove(ws)
        if who:
            storage.log_event({"type": "team_disconnected", "team": who}, auction.lot)
