import json, os, time

DATA_DIR = os.environ.get("DATA_DIR", "data")

def dpath(name):
    return os.path.join(DATA_DIR, name)

def bootstrap():
    if DATA_DIR == "data":
        return
    os.makedirs(DATA_DIR, exist_ok=True)
    import shutil
    for name in ["players.json", "teams.json", "squads.json"]:
        if not os.path.exists(dpath(name)) and os.path.exists(os.path.join("data", name)):
            shutil.copy(os.path.join("data", name), dpath(name))

bootstrap()

EVENTS = dpath("events.jsonl")
SNAP_DIR = dpath("snapshots")
SNAP = f"{SNAP_DIR}/latest.json"

def log_event(event, lot=None):
    os.makedirs(SNAP_DIR, exist_ok=True)
    line = {"ts": time.time(), "event": event}
    if lot:
        line["lot"] = {"player_id": lot.get("player_id"), "price": lot.get("price"),
                       "leader": lot.get("leader"), "status": lot.get("status")}
    with open(EVENTS, "a") as f:
        f.write(json.dumps(line) + "\n")

def save_snapshot(snap):
    os.makedirs(SNAP_DIR, exist_ok=True)
    tmp = SNAP + ".tmp"
    with open(tmp, "w") as f:
        json.dump(snap, f)
    os.replace(tmp, SNAP)

def load_snapshot():
    if not os.path.exists(SNAP):
        return None
    with open(SNAP) as f:
        return json.load(f)

ROSTER = dpath("roster.json")

def load_roster():
    if not os.path.exists(ROSTER):
        return {}
    with open(ROSTER) as f:
        return json.load(f)

def save_roster(roster):
    tmp = ROSTER + ".tmp"
    with open(tmp, "w") as f:
        json.dump(roster, f, indent=1)
    os.replace(tmp, ROSTER)

def save_team_data(auction):
    with open(dpath("teams.json")) as f:
        tj = json.load(f)
    for t in tj["teams"]:
        a = auction.teams[t["code"]]
        t["purse_lakh"] = a["purse_lakh"]
        t["slots"] = a["slots"]
        t["overseas_slots"] = a["overseas_slots"]
    tmp = dpath("teams.json") + ".tmp"
    with open(tmp, "w") as f:
        json.dump(tj, f, indent=1)
    os.replace(tmp, dpath("teams.json"))

    with open(dpath("squads.json")) as f:
        sq = json.load(f)
    out = {"note": sq.get("note", "")}
    for code, t in auction.teams.items():
        out[code] = t["retained"]
    tmp = dpath("squads.json") + ".tmp"
    with open(tmp, "w") as f:
        json.dump(out, f, indent=1)
    os.replace(tmp, dpath("squads.json"))
