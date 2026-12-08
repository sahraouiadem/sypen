# EnergyMind platform: STEG operator, technical manager, customer (design, 2026-12-08)

Replaces workstream F of the 2026-12-08 plan (Figma blocked, user's choice). The user lost the code of the
Next.js app shown in `C:\Users\sahra\Downloads\cap` (27 screenshots); this rebuilds it, better, on the real backend.

## Intent
A platform that WORKS (real services, never hardcoded) and shows the project's value at a glance to the TSYP14 jury
(deadline 12 Dec 2026): real event vs data problem, the confidence and the "I don't know" state, who decides (AI or
a person) and why, the trace of every decision, and two separate spaces (STEG and customer). Plus value: safer
decisions, customer awareness, better PV / battery use.

## Approaches (decided)
- Chosen (user): Next.js 16 + React 19 + TypeScript + Tailwind + three.js (@react-three/fiber, drei), `output: "export"`
  static build written into `agent/energymind_agent/service/static/platform/` and served by FastAPI at /platform, so
  the one-command stack and the real backend stay. The built bundle is committed (judges need no Node).
- Rejected: Vercel hosting of the live app (cannot reach the local Postgres / Neo4j / agent; named in the
  presentation as a deploy option only); Next server features (API routes, SSR) - the backend is FastAPI.
- The current vanilla UI moves to /platform-classic (fallback, unchanged).

## Look (from the user's screenshots)
Light UI, navy top bar (`EnergyMind` logo, space name, nav, live clock dot, user, Sign out), white cards on #F5F7FA,
Inter-like sans, tabular numerals. Status chips: "Real grid event" (red), "Data problem" (blue), "I don't know yet"
(amber), "A person decides" (amber), "by the AI alone" (green) + "reversible". Confidence bar with the 55 % "I don't
know" tick. Each fact in plain words first, engineer detail (SHAP, laws) folded below.

## Spaces and screens
Sign-in picks the role by API key (existing X-API-Key roles; client keys are bound to ONE house, see backend).

### STEG operator (role operator)
1. **Live neighbourhood** (home). Full-width three.js scene, camera flies Tunisia (country outline, cities) -> region
   -> feeder FDR-1 (13 houses on their buses from /v1/platform/feeder, MV/LV transformer, lines) -> a house. Power
   flows animate along the lines (speed ~ live kW from the stream SSE); houses with an open STEG-relevant alert pulse
   red/amber. Hover a house: tooltip (status, kW, open case). Click: House details. Breadcrumb levels
   Tunisia / Region / Neighbourhood / House. KPI strip: emergencies, data problems, houses normal x/13, feeder kW.
   Right column: Alerts sorted by urgency (red emergencies first), ONLY audience=steg (no customer-equipment
   issues); click -> Anomaly details. Once zoomed into the neighbourhood the alert bar stays docked while scrolling.
   Below the scene: transformer loading (%) and transformer voltage charts (live + history).
2. **House details**: consumption (main meter vs check meter), supply voltage with the allowed band, phases,
   anomaly history with actions taken and outcomes proved by a person, the customer's reactions.
3. **Anomaly details** (the centrepiece, also for the technical manager): title, three cards Real grid event /
   Data problem / I don't know yet (one selected), confidence bar + "why" paragraph (agent explanation), how it was
   checked (laws, neighbours/transformer, second meter), what the AI did alone (reversible) vs what waits for a person,
   ranked actions with VALUE (TND / kWh / customer-minutes, assumptions shown) -> approve / reject -> work order ->
   inspection -> record true cause; the customer's answer (agree / disagree); the agent's timeline (trace);
   SHAP/LIME folded. Approving a confirmed case offers "share to Noosphere".
4. **Noosphere**: network graph of neighbourhoods (Tunis FDR-1 = us, Sfax, Djerba, Tunis-2), sealed cards flowing as
   edges; card lifecycle pending -> approved (by client/operator) -> sealed -> retrieved -> revoked, signature /
   seal badges, what is shared (pattern only) vs never shared (household data). Candidates to approve.
5. **Client requests**: inbox of customer requests, reply, status.
6. **History**: everything (audit events, filterable, hash-chain verified badge).

### Technical manager (role tech_manager)
Anomaly details (read), Security: live alerts (SSE), ledger verification, access log, demo controls (admin).
Results: benchmark before/after the sensor_fault merge, scorecard, value delivered.

### Customer (role client, bound to one house)
1. **My home**: their 3D house only (PV roof, battery, line to the pole), "your home now" kW, messages from STEG
   (their alerts, plain words), 4 KPIs (last 24 h kWh, highest draw, evening-peak share, supply voltage), advice
   "for your bill and the neighbourhood" (PV self-use, battery, shift load), my consumption chart.
2. **Message (anomaly) details**: what happened in plain words, real event vs data problem, how sure the AI was, what
   to do, who decides, what the AI already did; **Do you agree?** yes / no + comment -> goes to STEG on the case.
   An agreed confirmed case may become a Noosphere candidate (existing client approval path).
3. **Messages & requests**: send a request to STEG, see replies.
4. **My equipment**: PV, battery, meter status and their issues (equipment-audience alerts).
Never shows neighbours' data (server-enforced by the house binding, not by the UI).

## Backend additions (FastAPI, agent service; tests required)
- Client keys bound to a house: `EM_CLIENT_KEYS="key1:house_02,key2:house_05"` (keep the single `client_api_key`
  working for the Noosphere approval). `GET /v1/me` -> {role, house|null, display}.
- Audience of an alert: `steg` | `customer` | `both`, computed from the cause family (equipment / PV / battery ->
  customer; grid, manipulation, measurement -> steg; real outage -> both). Added to /v1/platform/incidents rows.
- `GET /v1/platform/houses/{house}/series?hours=48` -> {t[], main_kw[], check_kw[]|null, voltage_v[], phases{L1,L2,L3}|null,
  band:[207,253]} from the measurement source the stack already serves (not invented; missing channel = null).
- `GET /v1/platform/transformer/series?hours=48` -> {t[], loading_pct[], voltage_v[], rating_kva}.
- Customer API (role client, house forced from the key, 403 on any other house):
  `GET /v1/customer/home`, `GET /v1/customer/messages`, `GET /v1/customer/messages/{id}`,
  `POST /v1/customer/messages/{id}/reply {agree: bool, comment}` (audited, visible on the case),
  `GET|POST /v1/customer/requests`, operator side `GET /v1/platform/requests`, `POST /v1/platform/requests/{id}/reply`.
  Requests and replies stored in the agent store (same DB as the investigations), audited, privacy lint passes.
- CORS for the Next dev server origin (dev only).

## Non-negotiables
Real endpoints only; detector weights and the 7 invariants untouched; the AI never accuses (security_check wording);
all existing suites stay green; no push without asking; a missing key/service -> ask the user.

## Left to the builder
Exact three.js geometry/camera paths, chart library (uPlot or visx), component structure, copy wording within the
plain-words rule, Tunisia outline source (a small public-domain GeoJSON committed with its licence).
