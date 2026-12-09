# Handoff, session 4 (9 Dec 2026): the agent's open cases show their work

Read first: `2026-12-09-session-3-HANDOFF.md` (environment, suites, open items) and this file. Phase 2 is due
**12 Dec 2026**. Nothing has been pushed. **Ask the user before any `git push`.**

## Update, later on 9 Dec (session 4b, "continue from the handoff")

Done and committed (agent suite **998 passed, 4 skipped**; paper still 7 pages, `check_tex.py` OK; architecture PDF
35 pages):
- `6ab12eb`: the deadline watchdog's fallback (`engine/execution.py`) also reports the work done (`done=`; it falls
  back to the minimal proposal if a hung state cannot be read). Stop reasons are now plain sentences in en/fr/ar
  (locale key `template.stop_reasons`). A law the physics could not size gets its own sentence (`law_unsized`) instead
  of "observed - V, expected - to - V". Tests in `test_explain.py` and `test_asset_causes.py` (the watchdog test fails
  without the fix).
- `aba2d0d`: Goal 2 wording in `docs/architecture/EnergyMind_Architecture.html` (Goal 2 row, the "No model" row, the
  gate sentence) with the PDF re-rendered (`.superpowers/sdd/sunny-twirling-bumblebee-of-*/build_arch.py`, run with
  system `python`), and one sentence in `paper/main.tex` (claim checker paragraph), compiled with tectonic.
  **Gotcha:** `EnergyMind_Architecture.html` and `paper/main.tex` are CRLF. Edit them in binary mode or restore CRLF,
  or the whole file shows as changed.
- **Verified live** on run `83189fdf00`: the model's explanation states that the checks were undecided and why. A
  template case lists "Asked neighbour_voltage_consistency, not decisive: the suspect's own deviation is below what
  this check can see…" plus every law and check. The stack was restarted after `aba2d0d` and is running.

Items 5 and 6 below are therefore **done**. Items 1 to 4 still need the user.

## Where things are

- Worktree: `C:\Users\sahra\sypen\.claude\worktrees\energymind-platform-redesign-5764aa`, branch
  `claude/energymind-platform-redesign-5764aa`. The working tree is clean apart from the untracked `stack.log`
  (never commit it).
- Commits this session (newest first):
  - `a2591bd` fix(agent): an open case keeps the work done; the case card reads the real law and check record
  - `446439e` feat(agent): an undecided check says why, and an open case shows the work done
- Suites after these commits: agent **985 passed, 4 skipped** (live Groq tests excluded); contracts **146 passed**.
  Services and knowledge were not touched this session.
- **The stack is running** on this worktree's code (agent on :8000, feeder on :8101, platform at
  http://127.0.0.1:8000/platform). It was restarted after `a2591bd`, with the stream on scenario S1.

## What the user asked, and what was done

The user reported that on house 04 the agent "never finishes" and the case said "Not enough data to answer",
"Neighbours' voltage unsupported" and "Second meter unsupported". They asked for **fix 1 only**: an undecided result
must not read as a dead end, and the agent's work should be shown and explained even when a case stays open. Their
words: "dont be categoric, put the agent work in value, even explainability goes a long way". The challenge goal this
serves is **Goal 2, confidence and explainability** (every flagged event gets a verdict a human can understand and
verify, plus a readable decision log). See the challenge PDF in `C:\Users\sahra\Downloads\`.

### Diagnosis (measured on the live run)
1. **The agent does finish.** All 6 cases ended with a proposal waiting for a person (`awaiting_approval`). This is by
   design: on v4 data `close_min` is 1.0 (`agent/configs/policy.yaml`), so nothing closes on its own.
2. **"Not enough data to answer" for the laws was a UI bug.** `CaseParts.tsx` looked for per-law entries in
   `law_screen`, which only holds counts. The per-law results are in `law_report.results`. So the card always said
   "not enough data", even when 6 laws were verified. Fixed.
3. **For fallback cases the checks also showed as "not asked".** The card read `proposal.checks_run`, which a fallback
   proposal left empty. It now reads the investigation's own `checks_run` (the detail payload's top-level field). Fixed.
4. **"Unsupported" checks did measure.** They are gated on purpose: "normal" is claimed only if the suspect reading
   moved enough for the check to see it. The feeder returns a clear note ("the suspect's own deviation is below what
   this check can see (gate 2.0x threshold)"), but the gateway replaced it with "check could not be evaluated". Fixed:
   the note is now carried everywhere.
5. **When every Groq key is rate-limited mid-case** (seen live: "rate limited on every key (8); the first comes back in
   656s"), the fallback proposal's written explanation dropped all the laws and checks already run. Fixed.
6. **L1/L2 are "not applicable" on purpose.** On v4 meters, current is derived from power and voltage, so L1 cannot be
   learned (commit `020e43d`). The calibration in `services/data/work/calibration-testbed/laws.json` has no L1/L2. Do
   not "fix" this.

### Code changes
- Contract: `CheckSummary.note` (default `""`) in `contracts/energymind_contracts/proposal.py`. The schemas
  `proposal.v1.json` and `investigation_resource.v1.json` and `contracts/docs/MESSAGES.md` were regenerated.
  **Gotcha:** `scripts/export_schemas.py` and `build_message_reference.py` write CRLF on Windows, which shows every
  schema as changed. Convert the files you need back to LF and `git checkout --` the rest.
- `agent/energymind_agent/infra/gateway.py`: an unsupported check returns the feeder's own note.
- `agent/energymind_agent/engine/investigation.py`: `checks_run` records `note`.
- `agent/energymind_agent/engine/agentic.py`: the `run_check` tool result gives the model a `why` field.
- `agent/energymind_agent/case/explain.py` plus locales `en`/`fr`/`ar`: the template says "Asked {check}, not
  decisive: {why}; it counts neither for nor against a cause" (new key `unsupported_why`). The "(gate …)" part is
  stripped, because the claim checker would reject its number.
- `agent/energymind_agent/llm/prompts/investigator.md`: when a case stays open, the explanation states what held, what
  was ruled out, what could not be decided and why, and what would decide it; never a bare "unsupported".
- `agent/energymind_agent/case/proposal_builder.py`: `fallback_proposal(..., done=Inquiry)` reports the work already
  done (explanation and `checks_run`). It is passed from `engine/proposal.py` (the model-unavailable path). The
  deadline watchdog in `engine/execution.py` still calls it without `done`. That is a possible follow-up.
- Web (`agent/platform-web/src`): `components/CaseParts.tsx` (the "How it was checked" card: plain answers per
  outcome, "Asked, not decisive here: <reason>", the law sentence, a "What this settled" line),
  `components/CaseView.tsx` (the model-unavailable sentence), and `lib/types.ts`. Rebuilt into
  `agent/energymind_agent/service/static/platform` (committed).
- Tests: `agent/tests/test_explain.py::test_an_undecided_check_says_why_without_its_internal_figure` (en/fr/ar) and
  `agent/tests/test_asset_causes.py::test_when_the_model_runs_out_of_quota_mid_case_the_fallback_still_reports_the_work_done`.
  I verified that the second test fails without the fix.

### Verified live
- Screenshot of case `INV-INC-FDR-1.run-41f4cb851e-1-0030-1` (house 01): the card now says "No: 2 broken, 3 hold. 12
  more could not apply here …", "Asked, not decisive here: the suspect's own deviation is below what this check can
  see …", and "Broken: Cable voltage drop (L6), Voltage sensitivity (L7)".
- **Not yet seen live:** a fallback explanation written after the restart (the `a2591bd` path). That case's text
  predates the restart. To confirm, run the watcher below and read the `EXPL:` line: it should list the checks and
  laws, not only "Detector verdict … Remaining causes … Investigation stopped".

## How to run things (traps included)

- **The venv's installed packages point at the main checkout** (`C:\Users\sahra\sypen`, branch `phase2`), not this
  worktree. Always set `PYTHONPATH` to this worktree, or the stack fails (`No module named
  'energymind_knowledge.cardvault'`) or silently runs the old code. Start the stack from Git Bash:
  ```
  W='C:\Users\sahra\sypen\.claude\worktrees\energymind-platform-redesign-5764aa'
  PYTHONPATH="$W\\agent;$W\\services;$W\\contracts;$W\\knowledge;$W\\physics" EM_STACK_DATASET_CONFIG=configs/dataset_testbed.yaml \
    nohup /c/Users/sahra/sypen/.venv/Scripts/python.exe agent/scripts/run_stack.py --platform > stack.log 2>&1 < /dev/null & disown
  ```
  To stop it, find the root `run_stack.py` process (the one whose parent is not another run_stack) and run
  `taskkill //PID <pid> //T //F`. Do not touch other sessions' processes.
- Tests (from Git Bash, one pytest run at a time; the agent suite takes about 13 minutes, so run it in the background):
  `cd agent && PYTHONPATH="<same as above>" python -m pytest -q -o addopts="" -p no:cacheprovider tests --ignore=tests/test_agent_live.py --ignore=tests/test_live_groq.py`
  (`test_live_groq.py` fails whenever the Groq keys are rate-limited. That is not a code fault.)
- Web build: `cd agent/platform-web && npx tsc --noEmit -p . && npm run build` (it copies into `service/static/platform`).
- Screenshots: `node <scratchpad>/shoot.mjs 'C:\Users\...\energymind-platform-redesign-5764aa' OPERATOR_KEY <outdir> "/steg/case/?id=<investigation_id>"`
  with `MSYS_NO_PATHCONV=1 WAIT=7000`. The worktree must be a **Windows** path. The script lives in the old session
  scratchpad `C:\Users\sahra\AppData\Local\Temp\claude\s\142473578658\scratchpad\` (it may be cleared; it is a
  small CDP script that sets sessionStorage `em.key`/`em.me` from `agent/.stack.env`).
- Watcher for an undecided case: `scratchpad/waitnote.py` (same folder). It polls `/v1/platform/incidents` for the
  current run and prints `checks_run` and the explanation.
- Read a feeder check's stored evidence: mint a scope token with `agent/scripts/integration_smoke.py:mint_token`
  (the secret is `SCOPE_SECRET` in `agent/.stack.env`), then `GET :8101/v1/evidence?ids=...&scope_token=...`.
- Secrets: keys live in `agent/.stack.env` and `.env`. Read them inside scripts; never print them.
- After any run of `tests/test_agent_live.py`: `git checkout -- results/agent/live_trace.json`.

## Still open (decisions belong to the user)

1. **Fix 2 (offered, not approved):** re-queue cases that ended "agent unavailable" so they are investigated again
   once a Groq key is free. Right now they stay on the template proposal.
2. **Too many low-confidence alarms** that no check can settle. Changing which alarms the agent investigates is a
   rule change. It needs a measured study like the other rules, not a threshold picked by hand.
3. Groq quota: all 8 keys rest often. Most live cases fall back to the template.
4. From session 3: push the branch (ask first); clean the vault leftovers (card N-99cc98c408, 2 alerts); Figma
   screens; drop the `upload_synth` schema if unwanted; the Qdrant client/server version mismatch (1.20 vs 1.15.4).
5. ~~Small follow-ups~~ (done in 6ab12eb): pass `done=` in the deadline watchdog (`engine/execution.py`). The template's last line
   "Investigation stopped: tool_failure" is jargon when the cause is the model's quota.
6. ~~Reports~~ (done in aba2d0d): the architecture HTML/PDF and `paper/` do not yet describe the "not decisive, here is why" wording. Add a
   line under Goal 2 (explainability) if the team wants it.

## Rules carried over (from memory and the user)
- Never push without asking for that push. Never replace the LLM with rules; a missing key or service means ask the
  user.
- Do not edit the user's other worktrees (`architecture-documentation-pdf-6decd3`, `energymind-paper-bonus-7e57ae`).
- Commit by path. End commit messages with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Agent code: no numeric literals in comparisons (`test_no_scripting`); no agent module may name testbed truth
  (`test_truth_never_reaches_the_agent`).
