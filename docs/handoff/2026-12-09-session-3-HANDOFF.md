# EnergyMind platform: handoff 3 (9 Dec 2026). Closes handoff 2.

Branch `claude/energymind-platform-redesign-5764aa`, all committed, **nothing pushed** (ask before any push).
Handoff 2 (`2026-12-08-session-2-HANDOFF.md`) still holds the restart commands, keys and pitfalls.

## What this session did (commits)
| Item | Result | Commits |
|---|---|---|
| 1 Screens | Work orders, Test lab, scenario picker, house tiers checked in headless Chrome (the operator key read from `agent/.stack.env` by script, never printed). 409 sentence and legal-moves-only confirmed. Header said "Live" after the replay ended: now "Stream done". The live screen listed one planted event once per stream run: it now follows the current run only (the replay status carries `run`, the token in `run-<token>-` incident ids); earlier runs stay on Cases. | 07351da, 81cfeec |
| 2 Reports | Architecture: testbed after G1 (>= 4.5 d apart, closest 4.9 d; what v4's clean rows can and cannot replace; 1744 truth rows, checked against the live DB), work orders, Test lab, scenario start, upload, ledger head; PDF re-rendered (35 pages). Paper: spacing sentence, `check_numbers.py` 141 verified, Tectonic build OK. | 73c3077 |
| 3 LOW findings | 6a fixed: ledger head anchored in `agent/data/stack/agent/ledger_head.json`, the chain check compares (delete it with a fresh vault DB; documented in `docs/report/vault-roles-and-demo-reset.md`). 7 fixed: recent reads are the newest rows. 9 deferred: no HTTP route shows `stream_start` (replay strips it, the platform proxies the stripped list, the inspection route needs the truth key); em_app can read it in the DB; fix = jitter the lead and reload. 11 deferred: the check results of a case live only in graph checkpoints, so k is counted on verdicts and cards are generalised to the verdict level (safe, coarser). Both named in the architecture report's limits. | d46f770, 73c3077 |
| 5 Upload | `up.ps1 -Dataset upload:synth` run for real (30 days of testbed readings re-exported, no truth): the stream crashed at once (empty transformer table -> `span()` IndexError). Fixed: span falls back to the houses; the upload's boundary table carries testbed.boundary's columns (pinned by a test). Verified live: 13 houses stream, cases open, scenarios and tiers hidden. The simulated inspector no longer reports "nothing found" on an upload (only a Try-it fault, whose answer is known). | b5da8a7, 483a6c3 |

Run `up.ps1` from a worktree with `$env:COMPOSE_PROJECT_NAME = "sypen"`: compose otherwise names the project after the
folder and collides with the running `sypen` containers. `up.ps1` opens the default browser when the stack is ready.

## Suites (9 Dec, worktree PYTHONPATH, one run at a time)
- services: 475 passed, 33 skipped. knowledge (live PG): 93 passed, 5 skipped.
- agent (without `test_live_groq.py` and the live test): 981 passed, 4 skipped.
- live Groq test (`tests/test_agent_live.py`), run twice. Run 1: the model investigated over 8 turns (context, three
  checks, two tools the test world does not configure, submit) and concluded; the test then crashed in its own print
  because `-s` output went to a cp1252 console (a non-breaking hyphen, U+2011, in the model's text; not a failure in normal capture). Run 2,
  right after: **cause found**: Groq answered 429 with retry-after 1045 s, after the 900 s deadline, so the agent stopped
  after one call with `agent_unavailable: rate limited` (the designed degradation, see the trace's `agent_unavailable`).
  The free-tier token quota is the limit (the 8 Dec "stream investigation sat ~17 min" is the same 1045 s wait). Not a code
  bug; a second key in the pool or a paid tier removes it. `results/agent/live_trace.json` restored after each run.

## Still open
- Figma screens (item 6): Starter-plan quota; ask the user before retrying.
- Vault leftovers from the 8 Dec demo (card N-99cc98c408, 2 alerts): acknowledge or start a fresh vault before the jury.
- `upload_synth` schema and `services/configs/dataset_upload_synth.yaml` (git-ignored) are a test upload: drop with the
  owner DSN (`DROP SCHEMA upload_synth CASCADE`) if not wanted.
- The stack is restarted on the testbed (S1) from this worktree; `stack.log` in the worktree root is its log (untracked).
