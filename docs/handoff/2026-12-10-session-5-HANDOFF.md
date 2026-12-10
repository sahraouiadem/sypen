# Handoff, session 5 (9-10 Dec 2026): the platform on branch phase2

Phase 2 is due **12 Dec 2026**. Work happens on branch `phase2` in `C:\Users\sahra\sypen` (pushed on 10 Dec at the
user's request). Ask the user before any later `git push`.

## Done (newest first)

- `06cce83` The authorisation window opens each time the client space opens; framed panels and solar output on the
  client's home.
- `8ed89ea` Solar houses (H02, H04, H09, H11, from the node context) show panels and a battery in the 3D neighbourhood.
- `21b45f9` Client consent: stored per house, audited; a refusal is enforced (403 on the house series, power dropped
  from the live figures).
- `8330bbf` Client space: one alert per incident (superseded versions used to flood it), the agent's diagnosis on each
  alert, requests page, declared equipment, weekly report.
- `cd58f05` Work orders: `GET /v1/platform/workorders/pending`; the page approves waiting visits in one click.
- Earlier the same day:
  - the live map redrawn, with only houses in emergency coloured;
  - the *Your decision* panel on cases and houses;
  - Noosphere approvals;
  - the region choice;
  - the stream rules (2 flagged steps, 15 % floor);
  - case list floor `live.hide_below: 0.15`.

Full write-up of the client side: `docs/report/client-space.md`.

## Suites

- Agent: about 1,024 passed. The only failures are the live Groq tests (`test_live_groq.py`, `test_groq_live.py`),
  which fail on the free tier's token and rate limits, not on code.
- `tests/test_customer.py`: 42 passed.

## Open

- The architecture PDF and the paper do not describe the client space or the consent. Their numbers are unchanged.
- The neighbourhood ground flickers: the country map and the neighbourhood ground overlap at the same height
  (z-fighting).
- Approving a case on the running stack was not exercised live (the auto-mode classifier blocks it). The path is
  covered by `tests/test_value_delivery.py`.
- Houses with no consent answer stay visible to the operator; strict opt-in is a one-line change in
  `service/platform.py` (`house_series_route`).

## Later the same day (session 5, part 2)

- **A case shows the investigation's result**, not the detector's doubt: *Real grid event*, *Data problem*, *Normal, no
  fault*, *To check on site* (nothing settled, or causes pointing two ways), *Investigating* while the agent works
  (`result_of` in `service/cases.py`). "I don't know yet" is gone from every screen; the detector's own "unsure below
  55 %" stays on its confidence bar only.
- **Requests are real conversations** (`request_messages` table): client and STEG answer each other until STEG closes the
  thread; STEG can write first to one household; whose turn it is shows on both sides. Older requests read unchanged.
- **policy-1.6: the agent sends a technician or asks STEG for a check alone** (`auto_dispatch`: `request_inspection`,
  `security_check`, `billing_review`). It opens a cancellable work order and writes why in STEG's inbox (origin
  `agent`, never shown to a client). Repairs, notices, relief plans and asset changes still wait for a person. Details
  and tests: `docs/report/actions-and-value.md`. The approval-machinery tests run with `auto_dispatch` empty
  (`tests/conftest.py`, marker `autonomy` for the tests of the shipped list).
