# EnergyMind platform: handoff 2 (8 Dec 2026, evening). Say "continue" and finish from here.

Phase 2 is due **12 Dec 2026**. Worktree: `C:\Users\sahra\sypen\.claude\worktrees\energymind-platform-redesign-5764aa`,
branch `claude/energymind-platform-redesign-5764aa`. Everything below is committed except where stated. **Nothing is pushed
and nothing may be pushed without the user saying so for that push** (memory: no-push-without-asking). Commits end with
`Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Read the first handoff too:
`docs/handoff/2026-12-08-platform-redesign-HANDOFF.md` (plan, decisions, Windows pitfalls). The approved plan is
`C:\Users\sahra\.claude\plans\sunny-twirling-bumblebee-of-09c8cd5f-96fa-4971-be3b-e31089d4fd5e.md`; briefs, reports and the
SDD ledger are in `.superpowers/sdd/sunny-twirling-bumblebee-of-09c8cd5f-96fa-4971-be3b-e31089d4fd5e/` (git-ignored).
Method: plan on Opus, code with Sonnet subagents (model sonnet, effort high), brief as a file, review the diff, commit by path.

## What is done (all committed)
| Plan item | State | Commits |
|---|---|---|
| A `sensor_fault` merge (output only, model untouched) | done, tested | 159b4e7 |
| B reports (benchmark PDF, architecture PDF, paper) | done, but numbers for the testbed predate the G1 rebuild | 3d6dbc0..95994ce, 82f6906 |
| C jury testbed in Postgres (13 houses, 8 scenarios, truth behind `em_inspector`) | done, loaded live (209,664 readings) | 37a0cc1, 5dc3bb6 |
| D value actions, work orders, scorecard `value_delivered` | done | 8a7a561, ac2524f |
| E sealed Noosphere cards, ledger, alerts, roles | done, live-verified | 38791db, 59b67b2, 7002e31, b9d16f7, **d954e3e** |
| F Next.js + three.js platform: STEG (live map, cases, noosphere, history, requests, **work orders, test lab**), manager, customer | built; see "not verified" | e16ce06.., 1de98d4, 8568cb9, 0049579, **2e21641** |
| Demo stream starts at a scenario window; scenario picker on the live screen | done | 8568cb9 |
| Upload bonus: owner-side validated loader, `upload:<slug>` dataset | done (CLI, not HTTP: an endpoint would need schema rights no service role may have) | b0986bd |

Live-verified this evening on the running stack: approve `dispatch_crew` -> work order WO-59eb31347bc6 opens; moves
open->in_progress, an illegal move returns 409 with the sentence; scorecard counts 45 customer-minutes; recording the true cause
makes a candidate; approving it sealed card `N-99cc98c408` with k=5; unauthorized read -> high alert; tamper -> critical
`TAMPERED` alert; restore -> chain ok. That click-through found and fixed a real bug (d954e3e): `store_catalogue` rejected every
stored incident (they are the coordinator's dict, not an `IncidentSnapshot`) and swallowed the error, so k was always 0.

## What is left, in the order to do it
1. **Look at the new screens in a browser and fix what is wrong.** The Work orders page (`/steg/workorders/`), the Test lab
   (`/steg/lab/`), the "Demo scenarios" card on the live screen and the house-tier table have only been type-checked and
   called with curl. The built-in browser pane does not share the clipboard, so signing in there needs the user to paste the
   operator key themselves (it is the `OPERATOR_KEY` line of `agent/.stack.env`; never print or write key values). If the user
   has Claude in Chrome connected, use that instead. Check: layout, empty states, the move buttons, the 409 sentence, the
   scenario "Start here" while a stream runs (buttons are disabled; "Stop stream" first), the house tiers.
2. **Reports: update the testbed numbers and describe the new parts.** The three reports describe the testbed as built before the
   G1 rebuild. After G1: truth rows 1796 -> 1744, spacing between scenarios 4.9 days (4.5 minimum, not 5: v4's clean files are
   identical on PV houses and cannot remove real grid or equipment events, so about 450 real-event rows and the PV-house faults
   stay). Also mention: work orders page and Test lab, scenario-window start, upload loader (`docs/report/bring-your-own-data.md`),
   the k-anonymity fix. Re-render the architecture PDF with `.superpowers/sdd/<plan>/build_arch.py` (a copy of the other
   session's `build.py` aimed at THIS worktree; the original points at the user's other worktree and must not be edited; the
   old scratchpad copy may be gone). Run `python paper/check_numbers.py` (passes with 140 numbers); Tectonic is at
   `C:\Users\sahra\tools\tectonic\tectonic.exe -X compile main.tex`. Never move or delete the user's other worktrees' files.
3. **Four LOW review findings** (from `.superpowers/sdd/<plan>/final-review.md`): 6b ledger-head anchoring/bypass residuals;
   7 `recent_reads` goes stale after 500 ledger rows; 9 `stream_start` leaks the window start in the public scenario catalogue
   (replay `/v1/replay/scenarios` strips it; check the inspection and the platform proxy do too); 11 `store_catalogue` builds
   signatures with `build_signature(p, [])`, i.e. without `res_`/`out_` features, so k is counted on the coarse level only.
4. **Run the full suites once** (nothing has run them all since d954e3e):
   - services (run FROM `services/`, a test uses a relative config path): 473 passed, 33 skipped at H2 time.
   - knowledge with `EM_TEST_PG_DSN` set from `.env` `POSTGRES_DSN` (never print it): 92 passed, 5 skipped (memory copies).
   - agent from `agent/`, `--ignore=tests/test_live_groq.py`: 977 passed, 4 skipped, **1 fail: `tests/test_agent_live.py`**.
   That live test calls the real Groq model (11 min, rewrites `results/agent/live_trace.json`): it failed with the investigation
   stopping `tool_failure` after one call. Cause not found (rate limit suspected, not confirmed; a stream investigation also sat
   ~17 min). Look at the Groq key quota/limits and the agent's LLM client before deciding. **After any run of it,
   `git checkout -- results/agent/live_trace.json`** (it holds the committed trace of the earlier successful run).
5. **Upload bonus loose ends:** `up.ps1 -Dataset upload:<slug>` is only parse-checked: run it for real on a synthetic folder;
   the simulated inspector reports "nothing found" on an upload (there is no answer key): hide it in the UI for uploads;
   a daylight-saving grid timezone is not handled by the loader (documented).
6. **Figma screens**: only tokens and 16 components exist (Figma MCP hit the Starter-plan quota and the 3-page limit; do not
   work around it). The code platform is the deliverable; ask the user whether to retry in Figma after a plan change.
7. Dataset note for the jury: the user decided "start the demo stream at each scenario window" (done). The jury picks the scenario
   in the "Demo scenarios" card; the stack starts at S1.

## State of the machine when the PC was shut down
- Docker Desktop must be running. The compose stack (project `sypen`: postgres, qdrant, neo4j) is healthy and keeps its volumes:
  `docker compose -p sypen --env-file C:\Users\sahra\sypen\.env up -d` if the containers are not up (this worktree also has
  its own `.env` with the Groq key, DB passwords, `EM_APP_DB_PASSWORD`, `EM_INSPECTOR_DB_PASSWORD`, `EM_VAULT_DB_PASSWORD`).
- The Python stack was started by hand from this worktree and dies with the PC. Start it again (Git Bash, from the worktree root):
  ```
  W='C:\Users\sahra\sypen\.claude\worktrees\energymind-platform-redesign-5764aa'
  export PYTHONPATH="$W\\agent;$W\\services;$W\\contracts;$W\\knowledge;$W\\physics"   # WINDOWS paths: Git Bash does not convert /c/...
  export EM_STACK_DATASET_CONFIG=configs/dataset_testbed.yaml
  nohup /c/Users/sahra/sypen/.venv/Scripts/python.exe agent/scripts/run_stack.py --platform > stack.log 2>&1 &
  ```
  Wait until `http://127.0.0.1:8000/healthz` answers 200 (about a minute; the Qdrant client/server version warning is harmless).
  Then open `http://127.0.0.1:8000/platform`. It starts streaming at scenario **S1**. To stop only this stack: find the `nohup ...
  run_stack.py` process of this worktree and `taskkill /PID <pid> /T /F` (the stack belongs to this worktree: its operator key works
  and the served bundle is this worktree's). Do not touch other sessions' processes.
- Keys: `agent/.stack.env` (git-ignored) has `OPERATOR_KEY`, `TECH_MANAGER_KEY`, `CLIENT_KEY`, `OPS_KEY` (admin: the demo controls),
  `CUSTOMER_KEY_1..3`, `TRUTH_KEY` (inspection only). `ADMIN_KEY` is the replay admin, not the platform admin.
- Case history was reset this evening: the old stores are in `agent/data/stack.bak-20261208` (162 MB, git-ignored; delete only
  if the user says). `agent/data/stack/agent/audit.jsonl` is an empty file ON PURPOSE: it stops `seed_demo_store` from copying
  the recorded 26 Nov demo run into the clean store.
- Demo leftovers in the Postgres vault (append-only, cannot be removed): card `N-99cc98c408`, 2 security alerts (acknowledge them
  in the manager console), 4 ledger entries. Tell the user before the jury demo if they want a fresh vault (needs a new vault DB;
  `docs/report/vault-roles-and-demo-reset.md`).
- k-anonymity can refuse a card early in a stream (fewer than 3 houses seen). That is the privacy rule, not a fault; a refused
  candidate stays refused.

## Pitfalls (they cost time before)
- Test runs: Windows-path PYTHONPATH as above, `-o addopts="" -p no:cacheprovider` (the repo's `addopts` has `-q`, which hides
  summaries). Services tests from `services/`. One pytest run at a time (overlapping runs garble output). Do not set `EMS_*`
  or `EM_*` variables for the services run. `services\data` and `.venv` are junctions to the main checkout.
- `test_no_scripting` bans numeric literals in comparisons in agent service code (no `len(x) >= 4`).
- `test_truth_never_reaches_the_agent`: no agent module may name `testbed_truth`, `evaluation/scenarios`, `EMS_TRUTH_KEY` or
  `em_inspector`; the agent env must hold no truth key, inspector DB role or owner DSN. So the UI has **no "reveal the answer
  key"** (the offline evaluation does that), by design.
- Next.js build: `cd agent/platform-web && npm run build` (typechecks, then rewrites the committed bundle under
  `agent/energymind_agent/service/static/platform/`, hashed filenames churn: expected). Edit files with the Edit tool, not a
  Python script that rewrites line endings.
- `scripts/db/vault_setup.py` creates `em_vault` and `EM_VAULT_DB_PASSWORD`; `run_stack` refuses to start the vault without it.
- Do not edit the user's other worktrees (`architecture-documentation-pdf-6decd3`, `energymind-paper-bonus-7e57ae`); copy only.
- Never replace the LLM with rules; a missing key or service means ask the user (memory).

## Definition of done for "finish the work"
Screens checked and fixed (item 1), reports updated and re-rendered with `check_numbers.py` passing (item 2), the four LOW
findings closed or consciously deferred with a line in the report (item 3), all three suites green except the one named live-Groq
test with its cause stated (item 4), everything committed on this branch, the stack restarted and healthy, and a final message
to the user with what changed and what is still open. Ask before pushing.
