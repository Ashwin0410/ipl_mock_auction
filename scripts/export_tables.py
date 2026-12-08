import json, os, csv
from datetime import datetime, timezone

# turns data/events.jsonl into csv tables in exports/

DATA_DIR = os.environ.get("DATA_DIR", "data")
EVENTS = os.path.join(DATA_DIR, "events.jsonl")
OUT = "exports"

def iso(ts):
    return datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%d %H:%M:%S.%f")[:-3]

def main():
    if not os.path.exists(EVENTS):
        print("no events file at", EVENTS)
        return
    os.makedirs(OUT, exist_ok=True)
    players = {p["id"]: p for p in json.load(open(os.path.join(DATA_DIR, "players.json")))}
    lines = [json.loads(l) for l in open(EVENTS)]

    bids = []
    rejected = []
    lots = []
    cur = None
    prev_bid_ts = None

    for l in lines:
        ev = l["event"]
        ts = l["ts"]
        t = ev.get("type")
        pid = (l.get("lot") or {}).get("player_id")
        if t == "lot_open":
            if cur and cur["outcome"] is None:
                cur["outcome"] = "abandoned"
                lots.append(cur)
            p = players.get(ev["player_id"], {})
            cur = {"player_id": ev["player_id"], "player": p.get("name"), "set": p.get("set_code"),
                   "base_lakh": ev.get("base"), "open_ts": ts, "close_ts": None, "outcome": None,
                   "winner": None, "final_price_lakh": None, "n_bids": 0, "bidders": set()}
            prev_bid_ts = None
        elif t == "bid":
            p = players.get(pid, {})
            gap = round(ts - prev_bid_ts, 3) if prev_bid_ts else None
            bids.append({"ts": iso(ts), "player_id": pid, "player": p.get("name"), "set": p.get("set_code"),
                         "team": ev["team"], "price_lakh": ev["price"], "seconds_since_prev_bid": gap})
            prev_bid_ts = ts
            if cur:
                cur["n_bids"] += 1
                cur["bidders"].add(ev["team"])
        elif t in ("bid_rejected", "leave_rejected"):
            rejected.append({"ts": iso(ts), "type": t, "team": ev["team"], "reason": ev["reason"],
                             "player_id": pid, "player": players.get(pid, {}).get("name")})
        elif t == "leave":
            rejected.append({"ts": iso(ts), "type": "leave", "team": ev["team"], "reason": "",
                             "player_id": pid, "player": players.get(pid, {}).get("name")})
        elif t == "sold" and cur:
            cur["outcome"] = "sold"
            cur["winner"] = ev["team"]
            cur["final_price_lakh"] = ev["price_lakh"]
            cur["close_ts"] = ts
            lots.append(cur)
            cur = None
        elif t == "unsold" and cur:
            cur["outcome"] = "unsold"
            cur["close_ts"] = ts
            lots.append(cur)
            cur = None
    if cur and cur["outcome"] is None:
        cur["outcome"] = "open_at_export"
        lots.append(cur)

    with open(f"{OUT}/bids.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["ts", "player_id", "player", "set", "team", "price_lakh", "seconds_since_prev_bid"])
        w.writeheader()
        w.writerows(bids)

    for lot in lots:
        lot["n_unique_bidders"] = len(lot.pop("bidders"))
        lot["duration_s"] = round(lot["close_ts"] - lot["open_ts"], 1) if lot["close_ts"] else None
        lot["open_ts"] = iso(lot["open_ts"])
        lot["close_ts"] = iso(lot["close_ts"]) if lot["close_ts"] else None
    with open(f"{OUT}/lots.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["player_id", "player", "set", "base_lakh", "outcome", "winner",
                                          "final_price_lakh", "n_bids", "n_unique_bidders", "open_ts", "close_ts", "duration_s"])
        w.writeheader()
        w.writerows(lots)

    with open(f"{OUT}/leaves_and_rejections.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["ts", "type", "team", "reason", "player_id", "player"])
        w.writeheader()
        w.writerows(rejected)

    snap_path = os.path.join(DATA_DIR, "snapshots/latest.json")
    if os.path.exists(snap_path):
        snap = json.load(open(snap_path))
        with open(f"{OUT}/final_squads.csv", "w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=["team", "player_id", "player", "role", "overseas", "price_lakh", "purse_left_lakh"])
            w.writeheader()
            for code, tv in snap["teams"].items():
                for b in tv["bought"]:
                    p = players.get(b["player_id"], {})
                    w.writerow({"team": code, "player_id": b["player_id"], "player": p.get("name"),
                                "role": p.get("role"), "overseas": p.get("overseas"),
                                "price_lakh": b["price_lakh"], "purse_left_lakh": tv["purse_lakh"]})
        print("final_squads.csv written from snapshot")
    else:
        print("no snapshot found, skipped final_squads.csv")

    roster_path = os.path.join(DATA_DIR, "roster.json")
    if os.path.exists(roster_path):
        roster = json.load(open(roster_path))
        with open(f"{OUT}/roster.csv", "w", newline="") as f:
            w = csv.writer(f)
            w.writerow(["team", "owner_name"])
            for code, name in sorted(roster.items()):
                w.writerow([code, name])
        print("roster.csv written")

    print("bids:", len(bids), "lots:", len(lots), "leaves and rejections:", len(rejected))
    print("done, see", OUT + "/")

if __name__ == "__main__":
    main()
