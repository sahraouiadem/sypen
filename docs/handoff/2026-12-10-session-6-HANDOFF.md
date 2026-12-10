# Session 6 handoff (2026-12-10): jury demo data, fixes, demo video

Branch `phase2`, last commit `ac77b8e`. Nothing pushed.

## Start the platform after a reboot

1. Start **Docker Desktop** and wait until it says it is running (`scripts\up.ps1` fails with
   "is Docker Desktop running?" otherwise).
2. From `C:\Users\sahra\sypen`: `powershell -ExecutionPolicy Bypass -File scripts\up.ps1`
3. Open http://127.0.0.1:8000/platform/ and sign in with a key.

## Accounts (sign-in is by key, no username or password)

The keys are in `agent/.stack.env`; copy the value after `=`.

| Who | Key |
|---|---|
| STEG operator | `OPERATOR_KEY` |
| Client House 01 (no solar, no battery) | `CUSTOMER_KEY_1` |
| Client House 02 (solar + battery) | `CUSTOMER_KEY_2` |
| Client House 03 (no solar) | `CUSTOMER_KEY_3` |
| Technical manager | `TECH_MANAGER_KEY` |
| Admin | `ADMIN_KEY` |

## Jury demo data (ready cases, already explained by the AI)

The database already holds finished cases with an LLM explanation, so the demo does not depend on Groq
being fast during the presentation. Show these (Cases page, or `/platform/steg/case/?id=<id>`):

| House | Case | State |
|---|---|---|
| House 01 (showcase: sensor bias, diagnosis approved by the operator, visible to the client) | `INV-INC-FDR-1.run-6da9ce71f2-15-0223-1` | superseded (client sees it) |
| House 01 | `INV-INC-FDR-1.run-0c59da31ca-14-0199-1` | closed |
| House 02 (solar + battery) | `INV-INC-FDR-1.run-6da9ce71f2-18-0226-1` | awaiting approval |
| House 03 | `INV-INC-FDR-1.run-0c59da31ca-9-0194-1` | closed |
| House 04 | `INV-INC-FDR-1.run-6da9ce71f2-16-0224-1` | awaiting approval |
| House 06 | `INV-INC-FDR-1.run-0c59da31ca-8-0193-8` | closed |
| House 09 | `INV-INC-FDR-1.run-6da9ce71f2-29-0237-1` | awaiting approval |
| House 10 | `INV-INC-FDR-1.run-6da9ce71f2-20-0228-2` | awaiting approval |
| House 11 | `INV-INC-FDR-1.run-6da9ce71f2-13-0221-1` | awaiting approval |
| House 12 | `INV-INC-FDR-1.run-6da9ce71f2-34-0242-1` | awaiting approval |

The data lives in the Docker volumes (`pg-data`, `neo4j-data`, `qdrant-data`) and in `agent/data/stack`.
A reboot keeps both. **Backup** taken with the platform stopped, in `demo-video/demo-data/` (git-ignored):

- `postgres.dump`: the investigation checkpoints (`pg_dump -Fc`).
- `stack/`: a copy of `agent/data/stack` (594 MB).

Restore, if a test run spoils the demo state (platform stopped, Docker running). From Git Bash in
`C:\Users\sahra\sypen` (PowerShell would mangle the binary redirect):

```bash
robocopy 'C:\Users\sahra\sypen\demo-video\demo-data\stack' 'C:\Users\sahra\sypen\agent\data\stack' //MIR
docker compose --env-file .env exec -T postgres pg_restore -U energymind -d energymind --clean --if-exists < demo-video/demo-data/postgres.dump
```

## What changed this session

- Language switch (EN/FR/ع) reloads the page, so the whole client page changes language; consent is not asked
  again for that reload (`lib/i18n.ts setLang`, `Consent.tsx`).
- Work orders "waiting for approval" hides actions that would fail with 409: the incident has a newer
  version, or the case paused under an older policy (`Engine.stale_reason`, two tests in
  `test_value_delivery.py`).

## Why the Live page can look empty (not a bug)

- Live shows only **open** cases of the **current** stream run. A restart starts a new run; older cases stay
  on the Cases page. Cases the agent closes ("no action needed") leave the Live list.
- The Groq free tier gives 8,000 tokens a minute; an investigation uses about 33,000. Each case takes minutes,
  and while one is investigated the stream slows to one 15-minute step every 120 s. A case can also end
  "unresolved" when the LLM budget runs out before its deadline.

## Demo video

Files in `demo-video/` (git-ignored): `take4.webm` is the best so far (2:41: operator, cases, a full case,
work orders, requests, House 01, House 02 with solar value, weekly report, notifications, Arabic, technical
manager). Its approval click failed with 409 (fixed since). `take5-crashed.webm` stopped after 12 s (exit 4,
cause not found yet).

Scripts are copied to `demo-video/scripts/` (`record2.mjs` = the 3-minute scenario, `frames.mjs` = review
frames). Run from that folder after `npm install` (playwright-core):

```bash
GPU=1 MSYS_NO_PATHCONV=1 node record2.mjs C:/Users/sahra/sypen/agent/.stack.env C:/Users/sahra/sypen/demo-video
```

Before recording: check `/v1/platform/workorders/pending` still lists an action for House 02 (the script
approves the House 02 row); the only one left was `dispatch_crew` on House 02.

## Next steps

1. Re-record the video (take 5), find the exit-4 crash, review frames, keep it near 3:00.
2. Proposed and waiting for the user's yes: on Live, keep the run's closed cases (greyed, with their result);
   an "Inject a fault" button on Live (reuses `/v1/platform/try/faults`); a live feed of the agent's steps
   (the stream already sends `belief_updated`); a speed control.
3. A paid Groq key (or a second key) would make investigations take seconds: the user must provide it.

## Tests

`test_value_delivery.py`, `test_platform.py`, `test_engine.py` pass after the fixes. The full suite was not
rerun this session (last full run: 77 files pass, live Groq tests excluded).

## Part 2 (same day)

- Case lists are fast: a finished case's row is built once (`incident_rows`, 9.5 s → 1.5 s a call). Commit `8e42cb0`.
- The platform is called **SYPEN** in the interface: logo `components/Logo.tsx` (`Mark`), favicon `app/icon.svg`,
  logo file `public/sypen-logo.svg`. The code, the services and the repo keep the name EnergyMind. Commit `36953ef`.
- The sign-in page now introduces SYPEN: what it does, detect → investigate → act, the detector figures (84 % of
  anomalous steps raise an alarm, 79 % of alarms are real, measured on the simulated feeder), and the three spaces.
- Live: "Recently handled by the agent" lists the latest finished cases from every run under the open alerts.
- Recording is paused at the user's request. Best take: `demo-video/take8.webm` (2:49); its Arabic scene still shows
  loading bars (the script fix, waiting for the reload, is in `record2.mjs` but not re-recorded). Takes were recorded
  before the SYPEN rename.

## Part 3 (same day): the demo version

**State:** the platform runs in demo mode (`scripts\demo.ps1`). Nothing pushed; last commit `b26d4da`.

### Start for recording

1. Docker Desktop running.
2. `powershell -ExecutionPolicy Bypass -File scripts\demo.ps1`: the platform with `SYPEN_DEMO_FAST`:
   - the stream clock steps every 10-30 s while the agent investigates (yaml pace 120-600 s unchanged for `up.ps1`);
   - an event investigates only its 2 most confident houses (`_top_nodes` in `stream.py`): an 11-house event ran
     11 investigations at once and spent every key's per-minute budget.
3. http://127.0.0.1:8000/platform/ ; keys in `agent/.stack.env` (operator, CUSTOMER_KEY_1/2/3, TECH_MANAGER_KEY).
4. The script to follow: `docs/demo-script.md` (3 minutes, one goal of the TSYP14 brief per minute; what to say).

### Groq: why investigations are slow today

- All 15 original keys spent their **daily** quota of `openai/gpt-oss-120b` (200,000 tokens per day per key; used
  196-198k on 2026-12-10 by recording takes and live runs). Groq answers 429 "tokens per day", retry in ~1 h; the
  quota refills over a rolling 24 h.
- The user added a 16th key (first in `GROQ_API_KEYS` in `.env`, git-ignored). Alone it gives 8,000 tokens a minute:
  an investigation (~13 calls, ~90k tokens) took ~8 minutes and its day allows 2-3 investigations.
- With the 16 keys fresh, an investigation takes about a minute. **Record tomorrow**, or open finished cases (their
  "Replay step by step"), or add keys from other Groq accounts.
- Check a key's daily budget: a ~6,000-token request answers 429 with "Used N" when the day is spent; a tiny
  request still passes and misleads.

### What changed in this part

- Labels: "To check on site" → **"Handed to a technician"**; the house's second meter → **"Check meter"**;
  "(copied, never recomputed)" removed from the detector verdict sentence (locales EN/FR/AR; old stored cases are
  cleaned when shown).
- **Client equipment:** when the only supported causes are the client's own battery, PV or inverter (family
  `asset`), the result is `equipment` ("Client equipment"; FR "Équipement du client", AR "تجهيزات الحريف"), the case
  says "The AI sent the client an SMS" (the client space's simulated SMS; no real SMS, no audited action), and Live
  lists it under "Recently handled". Battery and meter both supported stays "Handed to a technician".
- Design: a symbol on each result chip (`components/Icons.tsx`), a warning sign on the Emergencies and Data problems
  tiles when not zero, an emergency pulses, new alerts slide in; reduced motion stops all of it.
- Sign-in page: no jury note, no TSYP14 footnote.

### Next

1. Record the demo (by the user) on a day the keys are fresh, following `docs/demo-script.md`.
2. Optional: demo mode on a model with its own quota (e.g. `openai/gpt-oss-20b`), only if the user decides; the
   report states gpt-oss-120b.
3. Push only when the user says so.

## Part 4 (same day): the live platform works end to end

- 4 more Groq keys from the user (first in `GROQ_API_KEYS`, `.env`): 19 keys; 4 fresh today, the 15 others refill
  over 24 h.
- Fixed a live bug (`02ced1b`): the stream mounted "now" at the event's end while it posted the house's most
  confident window; when that window was not the last step, every case was born 900 s old and the policy
  (`max_evidence_age_s` 900) denied all its actions ("unresolved"). The case now opens at the end of the window it
  is sent (`_opened_at`, clock mode; the recorded-scenario mode is unchanged). Services suite passes.
- Measured after the fix in demo mode: House 13 investigated in 75 s (8 LLM calls), waits for the operator's
  approval; House 04 in 55 s (12 calls), closed by the agent alone. Anomalies come every few minutes of real time.

## Part 5 (same day): the showcase film

- `demo-video/showcase/sypen-showcase.mp4` (2:34, 1080p, 124 MB) and `sypen-showcase-web.mp4` (52 MB). Git-ignored.
- Sources in `demo-video/showcase/film/`: `narration.json` + `tts.py` (Piper), `mix.py` (timeline.json, score, mix), `Sypen.tsx`
  (Remotion), `opener/` (Lemo-Opuscar, Circuit Board style). Stills: `demo-video/scripts/showcase.mjs` → `showcase/shots/`.
  Rebuild: tts.py, mix.py, copy Sypen.tsx + timeline.json to `skill-downloads/openmontage/remotion-composer/src/sypen/`, then
  `npx remotion render src/sypen/Sypen.tsx Sypen <out.mp4> --public-dir=<film/public>` (about 15 minutes).
- Hero case: House 01 outage `INV-INC-FDR-1.run-fe0a332982-6-0359-2` (simulated inspection: outage confirmed; crew approved).
- Not to show as a success: `...817a24cc67-7-0375` (all-feeder voltage transient; the agent said sensor bias, the inspection found no
  fault). Its Noosphere card N-f45a897261 was withdrawn. By mistake N-6dd7bea2d4 ("Delay or replay") was withdrawn too: one card
  ("Outage") is left in circulation.
- Fixed: an action a person approved was labelled "by the AI alone" (`58adbce`).
- Live scorecard, simulated inspections: 17 found a cause the agent kept, 20 did not.
