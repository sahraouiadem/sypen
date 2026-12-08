"""The customer's space: `GET /v1/me`, and /v1/customer/* for a key bound to ONE house (EM_CLIENT_KEYS).

The house comes from the key, never from the request: a `house` query naming any other house is a 403, and a message
that is not about the caller's house does not exist for them. Every figure is computed from the caller's own readings
(the measurement store, the same series the platform draws); every threshold and every sentence is in
configs/platform.yaml. Nothing here decides anything about the grid: a reply and a request are only recorded, in the
store and in the hash-chained audit (their lengths, never their text or any reading).
"""
from __future__ import annotations

import secrets
from datetime import datetime

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, Field

import energymind_contracts as c

from .cases import incident_rows
from .series import house_series

FINISHED = ("closed", "failed", "superseded", "rejected_input")


class ReplyIn(BaseModel):
    agree: bool
    comment: str = Field(default="", max_length=5000)


class RequestIn(BaseModel):
    text: str = Field(min_length=1, max_length=5000)
    subject: str = Field(default="", max_length=5000)


def home_metrics(ser: dict, ccfg: dict) -> dict:
    """The home page's figures from one house's own series (a dict as house_series returns it)."""
    t, p, v = ser["t"], ser["main_kw"], ser["voltage_v"]
    pct = ccfg["percent"]
    cad = ser["cadence_s"]
    if cad is None and len(t) > 1:
        cad = (datetime.fromisoformat(t[1]) - datetime.fromisoformat(t[0])).total_seconds()
    dt_h = cad / ccfg["seconds_per_hour"] if cad else None
    pts = [(ts, x) for ts, x in zip(t, p or []) if x is not None]
    use = [(ts, max(x, 0.0)) for ts, x in pts]                      # net import; below zero the home exports
    total = sum(x for _, x in use) * dt_h if dt_h and use else None
    h0, h1 = ccfg["evening_hours"]
    evening = sum(x for ts, x in use if h0 <= datetime.fromisoformat(ts).hour < h1) * dt_h if dt_h and use else None
    peak = max(pts, key=lambda a: a[1]) if pts else None
    now = pts[-1] if pts else None
    out = {"now": {"kw": now[1], "at": now[0]} if now else None,
           "kwh_24h": None if total is None else round(total, 2),
           "export_kwh_24h": round(sum(max(-x, 0.0) for _, x in pts) * dt_h, 2) if dt_h and pts else None,
           "highest_draw": {"kw": peak[1], "at": peak[0]} if peak else None,
           "evening_peak": {"share": round(evening / total, 3) if total else None, "from_h": h0, "to_h": h1}}
    vs = [(ts, x) for ts, x in zip(t, v or []) if x is not None]
    lo, hi = ser["band"]
    out["supply_voltage"] = ({"now_v": vs[-1][1], "min_v": min(x for _, x in vs), "max_v": max(x for _, x in vs),
                              "band": ser["band"], "within_band": lo <= vs[-1][1] <= hi,
                              "outside_share": round(sum(1 for _, x in vs if not lo <= x <= hi) / len(vs), 3)}
                             if vs else None)
    out["equipment"] = {"has_pv": ser["pv_kw"] is not None, "has_battery": ser["battery_soc"] is not None}
    advice, acfg, hours = [], ccfg["advice"], ccfg["home_hours"]
    share = out["evening_peak"]["share"]
    if share is not None and share > acfg["evening_share_high"]:
        advice.append({"kind": "load_shift", "numbers": {"evening_share": share, "from_h": h0, "to_h": h1},
                       "text": acfg["text"]["load_shift"].format(share_pct=round(share * pct), hours=hours, from_h=h0,
                                                                  to_h=h1)})
    pv = [x for x in (ser["pv_kw"] or []) if x is not None]
    if pv and dt_h and sum(pv) > 0:
        pv_kwh, exp = sum(pv) * dt_h, out["export_kwh_24h"] or 0.0
        used = max(0.0, 1 - exp / pv_kwh)
        if used < acfg["pv_self_use_low"]:
            advice.append({"kind": "pv_self_use", "numbers": {"pv_kwh": round(pv_kwh, 2), "export_kwh": exp,
                                                               "used_share": round(used, 3)},
                           "text": acfg["text"]["pv_self_use"].format(pv_kwh=round(pv_kwh, 1), hours=hours,
                                                                       export_kwh=round(exp, 1),
                                                                       used_pct=round(used * pct))})
    soc = [x for x in (ser["battery_soc"] or []) if x is not None]
    if soc and max(soc) - min(soc) < acfg["battery_swing_low"]:
        swing = max(soc) - min(soc)
        advice.append({"kind": "battery", "numbers": {"swing": round(swing, 3)},
                       "text": acfg["text"]["battery"].format(swing_pct=round(swing * pct), hours=hours)})
    out["advice"] = advice
    return out


def build_router(engine, store, audit, settings, ports, scope, clock, identity, pcfg: dict) -> APIRouter:
    r = APIRouter()
    ccfg, roles = pcfg["customer"], pcfg["roles"]
    plain = ccfg["plain"]

    def mine(x_api_key: str | None = Header(default=None), house: str | None = Query(default=None)) -> str:
        role, bound = identity(x_api_key)
        if role != "customer":
            raise HTTPException(403, f"role '{role}' is not a customer key: it is not bound to a house")
        if house is not None and house != bound:
            raise HTTPException(403, "a customer key reads its own house only")
        return bound

    @r.get("/v1/me")
    def me(x_api_key: str | None = Header(default=None)):
        role, house = identity(x_api_key)
        return {"role": "client" if role == "customer" else role, "house": house,
                "display": roles["customer_display"].format(house=house) if house else roles["display"].get(role, role)}

    # ---------------- my home ----------------
    @r.get("/v1/customer/series")
    def my_series(hours: int | None = None, house: str = Depends(mine)):
        return house_series(ports, scope, settings, clock, pcfg, house, hours)

    @r.get("/v1/customer/home")
    def home(house: str = Depends(mine)):
        ser = house_series(ports, scope, settings, clock, pcfg, house, ccfg["home_hours"])
        return {"house": house, **home_metrics(ser, ccfg), "window": ser["window"], "missing": ser["missing"]}

    # ---------------- messages: the cases about my house, in plain words ----------------
    def words(row: dict) -> dict:
        kinds = row["causes"].get("supported", [])
        kind = kinds[0] if kinds else None
        return (plain["by_kind"].get(kind) or plain["by_family"].get(c.HYPOTHESIS_FAMILY.get(kind or ""))
                or plain["undecided"])

    def message(row: dict, reply: dict | None) -> dict:
        w = words(row)
        return {"id": row["investigation_id"], "incident_id": row["incident_id"], "at": row["start"] or row["updated_at"],
                "audience": row["audience"], "status": "closed" if row["state"] in FINISHED else "open",
                "title": w["title"], "what_happened": w["what_happened"],
                "kind": ccfg["verdict_words"].get(row["label"]), "reply": reply}

    def my_rows(house: str) -> list[dict]:
        return [x for x in incident_rows(engine, store, pcfg) if house == x["node"] or house in (x["nodes"] or [])]

    def reply_of(incident_id: str, house: str) -> dict | None:
        got = store.customer_replies(incident_id, house)
        return got[-1] if got else None

    @r.get("/v1/customer/messages")
    def messages(house: str = Depends(mine)):
        rows = my_rows(house)[:ccfg["messages_max"]]
        return {"house": house, "messages": [message(x, reply_of(x["incident_id"], house)) for x in rows]}

    def mine_by_id(message_id: str, house: str) -> dict:
        row = next((x for x in my_rows(house) if x["investigation_id"] == message_id), None)
        if row is None:
            raise HTTPException(404, f"no message {message_id}")
        return row

    @r.get("/v1/customer/messages/{message_id}")
    def message_detail(message_id: str, house: str = Depends(mine)):
        row = mine_by_id(message_id, house)
        st = engine.snapshot(message_id) or {}
        res = engine.resource(message_id)
        executed = set((st.get("executed") or {}).keys())
        who = "person" if row["pending"] else "ai" if executed else "none"
        did = [str(getattr(a.action, "value", a.action)).replace("_", " ") for a in
               (res.proposal.proposed_actions if res.proposal else []) if a.action_hash in executed]
        return {**message(row, reply_of(row["incident_id"], house)), "what_to_do": words(row)["what_to_do"],
                "confidence": row["confidence"], "who_decides": ccfg["who_decides"][who], "decided_by": who,
                "ai_did": did}

    @r.post("/v1/customer/messages/{message_id}/reply")
    def reply(message_id: str, body: ReplyIn, house: str = Depends(mine)):
        row = mine_by_id(message_id, house)
        if len(body.comment) > ccfg["comment_max"]:
            raise HTTPException(422, f"the comment is at most {ccfg['comment_max']} characters")
        store.customer_reply_set(row["incident_id"], house, body.agree, body.comment.strip(), clock.now().isoformat())
        audit.append({"type": "customer_reply", "incident_id": row["incident_id"], "house": house,
                      "agree": body.agree, "comment_chars": len(body.comment)})
        return reply_of(row["incident_id"], house)

    # ---------------- requests to STEG ----------------
    @r.get("/v1/customer/requests")
    def my_requests(house: str = Depends(mine)):
        return {"house": house, "requests": store.requests(house)}

    @r.post("/v1/customer/requests", status_code=201)
    def new_request(body: RequestIn, house: str = Depends(mine)):
        if len(body.text) > ccfg["request_text_max"] or len(body.subject) > ccfg["request_subject_max"]:
            raise HTTPException(422, f"a request is at most {ccfg['request_text_max']} characters and its subject "
                                     f"{ccfg['request_subject_max']}")
        if not body.text.strip():
            raise HTTPException(422, "the request is empty")
        req = {"request_id": f"R-{secrets.token_hex(4)}", "house": house, "subject": body.subject.strip(),
               "text": body.text.strip(), "created_at": clock.now().isoformat()}
        store.request_add(req)
        audit.append({"type": "customer_request", "request_id": req["request_id"], "house": house,
                      "text_chars": len(req["text"])})
        return store.request_get(req["request_id"])

    return r
