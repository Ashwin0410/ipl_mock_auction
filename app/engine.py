import json

ROLE_ORDER = ["BAT", "AR", "WK", "BOWL"]

def load_json(path):
    with open(path) as f:
        return json.load(f)

class Auction:
    def __init__(self, data_dir="data"):
        self.players = {p["id"]: p for p in load_json(f"{data_dir}/players.json")}
        tj = load_json(f"{data_dir}/teams.json")
        self.rules = tj["rules"]
        squads = load_json(f"{data_dir}/squads.json")
        self.teams = {}
        for t in tj["teams"]:
            code = t["code"]
            self.teams[code] = {
                "code": code, "name": t["name"], "color": t["color"],
                "text_on_color": t["text_on_color"],
                "purse_lakh": t["purse_lakh"], "slots": t["slots"],
                "overseas_slots": t["overseas_slots"],
                "retained": squads.get(code, []),
                "bought": [],
            }
        self.lot = None
        self.sold = []
        self.unsold = []
        self.done_ids = set()
        self.requests = {}
        self.paused = False

    def step_lakh(self, bid):
        for s in self.rules["increments_lakh"]:
            if s["upto_lakh"] is None or bid < s["upto_lakh"]:
                return s["step"]
        return 25

    def next_price(self):
        if not self.lot:
            return None
        if not self.lot["bids"]:
            return self.lot["base"]
        cur = self.lot["price"]
        return cur + self.step_lakh(cur)

    def max_bid(self, code):
        t = self.teams[code]
        squad_now = len(t["retained"]) + len(t["bought"])
        need_after = max(0, self.rules["squad_min"] - squad_now - 1)
        reserve = need_after * 30
        return t["purse_lakh"] - reserve

    def can_bid(self, code):
        if not self.lot or self.lot["status"] not in ("open", "decision", "window"):
            return False, "no live lot"
        if self.paused:
            return False, "auction paused"
        t = self.teams[code]
        if self.lot["leader"] == code:
            return False, "already leading"
        if t["slots"] - len(t["bought"]) <= 0:
            return False, "no slots left"
        p = self.players[self.lot["player_id"]]
        if p["overseas"]:
            os_used = sum(1 for b in t["bought"] if self.players[b["player_id"]]["overseas"])
            if t["overseas_slots"] - os_used <= 0:
                return False, "no overseas slots left"
        if self.next_price() > self.max_bid(code):
            return False, "cannot afford next bid"
        return True, "ok"

    def open_lot(self, player_id):
        p = self.players[player_id]
        self.lot = {
            "player_id": player_id, "base": p["base_price_lakh"],
            "price": None, "leader": None, "bids": [], "out": set(),
            "status": "open",
        }
        return {"type": "lot_open", "player_id": player_id, "base": p["base_price_lakh"]}

    def bid(self, code):
        ok, why = self.can_bid(code)
        if not ok:
            return None, why
        price = self.next_price()
        self.lot["bids"].append({"team": code, "price": price})
        self.lot["price"] = price
        self.lot["leader"] = code
        self.lot["status"] = "open"
        self.lot["out"].discard(code)
        return {"type": "bid", "team": code, "price": price}, "ok"

    def leave(self, code):
        if not self.lot or self.lot["status"] not in ("open", "decision", "window"):
            return None, "no live lot"
        if self.lot["leader"] == code:
            return None, "leader cannot leave"
        self.lot["out"].add(code)
        return {"type": "leave", "team": code}, "ok"

    def undo_bid(self):
        if not self.lot or not self.lot["bids"]:
            return None, "nothing to undo"
        gone = self.lot["bids"].pop()
        if self.lot["bids"]:
            last = self.lot["bids"][-1]
            self.lot["price"] = last["price"]
            self.lot["leader"] = last["team"]
        else:
            self.lot["price"] = None
            self.lot["leader"] = None
        self.lot["status"] = "open"
        return {"type": "undo", "removed": gone}, "ok"

    def mark_sold(self):
        if not self.lot or not self.lot["leader"]:
            return None, "no leader to sell to"
        code = self.lot["leader"]
        pid = self.lot["player_id"]
        price = self.lot["price"]
        t = self.teams[code]
        t["purse_lakh"] -= price
        t["bought"].append({"player_id": pid, "price_lakh": price})
        rec = {"player_id": pid, "team": code, "price_lakh": price}
        self.sold.append(rec)
        self.done_ids.add(pid)
        self.lot["status"] = "sold"
        return {"type": "sold", **rec}, "ok"

    def mark_unsold(self):
        if not self.lot:
            return None, "no lot"
        pid = self.lot["player_id"]
        self.unsold.append(pid)
        self.done_ids.add(pid)
        self.lot["status"] = "unsold"
        return {"type": "unsold", "player_id": pid}, "ok"

    def re_auction(self):
        if not self.lot:
            return None, "no lot"
        pid = self.lot["player_id"]
        if self.lot["status"] == "sold":
            rec = self.sold.pop()
            t = self.teams[rec["team"]]
            t["purse_lakh"] += rec["price_lakh"]
            t["bought"] = [b for b in t["bought"] if b["player_id"] != pid]
        self.done_ids.discard(pid)
        if pid in self.unsold:
            self.unsold.remove(pid)
        return self.open_lot(pid), "ok"

    def recount(self, code):
        t = self.teams[code]
        t["slots"] = self.rules.get("squad_max", 25) - len(t["retained"])
        t["overseas_slots"] = self.rules.get("max_overseas", 8) - sum(1 for p in t["retained"] if p["overseas"])

    def squad_remove(self, code, name):
        t = self.teams.get(code)
        if not t:
            return None, "unknown team"
        for p in t["retained"]:
            if p["name"] == name:
                t["retained"].remove(p)
                self.recount(code)
                return {"type": "squad_remove", "team": code, "name": name}, "ok"
        return None, "player not in squad"

    def squad_move(self, code, name, to_code):
        t = self.teams.get(code)
        d = self.teams.get(to_code)
        if not t or not d:
            return None, "unknown team"
        for p in t["retained"]:
            if p["name"] == name:
                t["retained"].remove(p)
                d["retained"].append(p)
                self.recount(code)
                self.recount(to_code)
                return {"type": "squad_move", "team": code, "to": to_code, "name": name}, "ok"
        return None, "player not in squad"

    def squad_add(self, code, name, role, overseas):
        t = self.teams.get(code)
        if not t:
            return None, "unknown team"
        if role not in ROLE_ORDER:
            return None, "role must be BAT, AR, WK or BOWL"
        if not name:
            return None, "name required"
        t["retained"].append({"name": name, "role": role, "overseas": bool(overseas)})
        self.recount(code)
        return {"type": "squad_add", "team": code, "name": name, "role": role, "overseas": bool(overseas)}, "ok"

    def squad_role(self, code, name, role):
        t = self.teams.get(code)
        if not t:
            return None, "unknown team"
        if role not in ROLE_ORDER:
            return None, "role must be BAT, AR, WK or BOWL"
        for p in t["retained"]:
            if p["name"] == name:
                p["role"] = role
                return {"type": "squad_role", "team": code, "name": name, "role": role}, "ok"
        return None, "player not in squad"

    def add_request(self, code, player_ids):
        pool = [pid for pid in player_ids if pid in self.players and pid not in self.done_ids]
        self.requests[code] = pool
        return {"type": "requests", "team": code, "count": len(pool)}

    def request_queue(self):
        seen, queue = set(), []
        for code, pids in self.requests.items():
            for pid in pids:
                if pid not in seen and pid not in self.done_ids:
                    seen.add(pid)
                    queue.append(pid)
        return queue

    def team_public(self, code):
        t = self.teams[code]
        os_used = sum(1 for b in t["bought"] if self.players[b["player_id"]]["overseas"])
        squad = len(t["retained"]) + len(t["bought"])
        roles = {r: sum(1 for p in t["retained"] if p["role"] == r) for r in ROLE_ORDER}
        for b in t["bought"]:
            r = self.players[b["player_id"]]["role"]
            key = {"BATTER": "BAT", "ALL-ROUNDER": "AR", "WICKETKEEPER": "WK", "BOWLER": "BOWL"}[r]
            roles[key] += 1
        retained_os = sum(1 for p in t["retained"] if p["overseas"])
        return {
            "code": code, "name": t["name"], "color": t["color"],
            "text_on_color": t["text_on_color"],
            "purse_lakh": t["purse_lakh"],
            "slots_left": t["slots"] - len(t["bought"]),
            "overseas_slots_left": t["overseas_slots"] - os_used,
            "squad_size": squad, "overseas_total": retained_os + os_used,
            "roles": roles, "bought": t["bought"], "retained": t["retained"],
            "max_bid_lakh": self.max_bid(code),
        }

    def public_state(self):
        lot = None
        if self.lot:
            lot = {k: v for k, v in self.lot.items() if k != "out"}
            lot["out"] = sorted(self.lot["out"])
            lot["player"] = self.players[self.lot["player_id"]]
            lot["next_price"] = self.next_price()
        return {
            "lot": lot, "paused": self.paused,
            "teams": {c: self.team_public(c) for c in self.teams},
            "sold_count": len(self.sold), "unsold_count": len(self.unsold),
            "sold": self.sold,
            "unsold": self.unsold,
            "done_ids": sorted(self.done_ids),
            "remaining": len(self.players) - len(self.done_ids),
        }

    def snapshot(self):
        return {
            "teams": {c: {"purse_lakh": t["purse_lakh"], "bought": t["bought"]} for c, t in self.teams.items()},
            "sold": self.sold, "unsold": self.unsold,
            "done_ids": sorted(self.done_ids), "requests": self.requests,
            "lot": None if not self.lot else {**{k: v for k, v in self.lot.items() if k != "out"}, "out": sorted(self.lot["out"])},
        }

    def restore(self, snap):
        for c, tv in snap["teams"].items():
            self.teams[c]["purse_lakh"] = tv["purse_lakh"]
            self.teams[c]["bought"] = tv["bought"]
        self.sold = snap["sold"]
        self.unsold = snap["unsold"]
        self.done_ids = set(snap["done_ids"])
        self.requests = snap.get("requests", {})
        if snap.get("lot"):
            self.lot = {**snap["lot"], "out": set(snap["lot"]["out"])}
