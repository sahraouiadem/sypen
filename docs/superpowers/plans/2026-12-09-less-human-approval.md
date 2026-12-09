# Less Human Approval, Earned by Evidence: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fewer cases need a person, because (1) the evidence settles more of them, (2) quiet cases skip the approval
queue, (3) automation is earned from operators' own decisions, and (4) each remaining approval is cheaper. No safety
line moves without a measurement.

**Architecture:** Four parts, in order of value. **A**: the weighing study learns a threshold *per cause* and gains two
new pieces of evidence: a planned-maintenance calendar (a new feeder check, `maintenance_window`) and a closing
precondition for replays on PV houses (the neighbour PV check must have answered). **B**: a measured "quiet case"
triage sends low-confidence cases where nothing was found to a review list, not the approval queue. **C**: shadow mode
records what the AI would have done next to each human decision and shows agreement per rule. **D**: batch approval of
similar, safe actions. The policy version goes from `policy-1.5` to `policy-1.6`.

**Tech Stack:** Python 3.14 (FastAPI, pandas, pydantic contracts), LangGraph engine, Next.js 16 static export
(`agent/platform-web`), PostgreSQL testbed schema, pytest.

**Spec:** the proposal the user approved on 9 Dec 2026 ("how can we reduce the need for human approval", all four
points approved). Its substance is restated under Decisions below, because it exists only in that conversation. Also
read `docs/handoff/2026-12-09-session-4-HANDOFF.md` (environment, traps, rules).

## Decisions (the spec, restated)

- Why cases reach people today: `agent/configs/policy.yaml` sets `belief.close_min: 1.0`. The v4 weighing replay
  (`results/agent/belief_calibration.json`) closed 16 held-out cases at threshold 0.80, and 6 were wrong: comms
  maintenance read as `frozen_or_dropout` 4 times, a cloud passage read as `delay_or_replay` once, and a voltage sensor
  fault read as `delay_or_replay` once.
- **The user's limit is 1 wrong closure in 10** (`--limit 0.10`, `--min-closures 5`). It applies **per cause** from now on.
- The maintenance calendar is an *operational record* a utility holds (planned gateway work). For the testbed it is
  built from the v4 hard negatives labelled `hn_comms_maintenance`, and **only** those rows: never fault labels, never
  `testbed_truth`. Its honesty limit (a perfect calendar) is measured by also running the study with a calendar that is
  missing 20 % of its entries (`--calendar-coverage 0.8`).
- Quiet-case triage, shadow promotion and batch approval each have a measured or fixed gate, given in their tasks. A
  rule that fails its gate ships **switched off** (`enabled: false`), with the measurement recorded.
- Always human, whatever is measured: any action with `mutates_asset: true`, every field action from policy-1.5
  (`dispatch_crew`, `notify_customers`, `billing_review`, `security_check`, relief plan, remote meter restart), and
  any case with `falsified_reporting` at or above `falsified_alert` (0.05).

## Global Constraints

- Work in worktree `C:\Users\sahra\sypen\.claude\worktrees\energymind-platform-redesign-5764aa`, branch
  `claude/energymind-platform-redesign-5764aa`. **Never push without asking the user for that push.**
- `PYTHONPATH` must point at this worktree (the venv's packages point at the main checkout). Test command:
  `PYTHONPATH="$W\\agent;$W\\services;$W\\contracts;$W\\knowledge;$W\\physics" python -m pytest -q -o addopts="" -p no:cacheprovider <tests>`.
  Run one pytest at a time. The full agent suite takes about 15 minutes: run it in the background, and exclude
  `tests/test_agent_live.py` and `tests/test_live_groq.py`.
- Agent code may not name `testbed_truth`, `evaluation/scenarios`, `EMS_TRUTH_KEY` or `em_inspector`
  (`test_truth_never_reaches_the_agent`). Agent service code has no numeric literals in comparisons (`test_no_scripting`):
  thresholds live in `agent/configs/*.yaml`.
- Every elimination in `agent/configs/reasoning.yaml` must be backed by measured observations (ADR-6,
  `agent/tests/test_check_eliminations.py`). New evidence enters as likelihoods and `supports`, never as an elimination
  unless a measurement backs it.
- Never replace the LLM with rules; a missing key or service means ask the user.
- Contracts: after a model change run `contracts/scripts/export_schemas.py` and `build_message_reference.py`. Keep only
  the files whose content changed, convert them to LF, and `git checkout --` the rest (the scripts write CRLF).
- Commit by path, never `stack.log`. End each message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Benchmarks read labels offline only (rule R10). Their JSON goes under `results/`. Numbers quoted in the paper go
  through `paper/check_numbers.py`.
- Web: `cd agent/platform-web && npx tsc --noEmit -p . && npm run build`, and commit
  `agent/energymind_agent/service/static/platform`.
- `docs/architecture/EnergyMind_Architecture.html` and `paper/main.tex` are CRLF: edit them in binary mode.

## Review Focus

1. **A real dropout during scheduled maintenance**: the calendar must not explain it away. Expected: `planned_maintenance`
   only shifts likelihoods (it never eliminates), and the study reports how many real faults overlapped a calendar
   entry. Pinned in Task 5.
2. **No calendar at all** (upload data, other sites): the check is `unsupported` with the note "no maintenance calendar
   for this site", never an error or a silent "no maintenance". Pinned in Task 4.
3. **Time zones**: calendar rows are stored naive in local time, while readings are tz-aware. The overlap must be
   computed in the grid's time zone. Pinned in Task 3.
4. **A batch where one item was already decided or expired**: that item returns its own 409, the others go through, and
   the response lists each result. Pinned in Task 11.
5. **A quiet case repeating on one house** (3 in 24 h): the existing under-trust guard still adds an inspection, so
   triage never buries a recurring fault. Pinned in Task 9.

---

## Part A: settle more cases with evidence

### Task 1: The weighing study learns a threshold per cause and records its evidence

**Files:**
- Modify: `services/energymind_services/benchmark/belief_calibration.py`
- Test: `services/tests/test_belief_calibration.py`

**Interfaces:**
- Produces: `calibrate_by_cause(events: list[dict], *, limit: float, thresholds: list[float], min_closures: int) -> dict[str, dict]`,
  keyed by cause (`event["lead"]`). Each value has the same keys `calibrate()` returns (`close_min`, `validated_causes`,
  `reason`, `by_threshold`).
- Produces: each replayed event row gains `"applied": [[check, outcome], ...]`, `"house_id"` and
  `"hard_negative": <hn label or None>`. The study JSON gains `"by_cause": calibrate_by_cause(...)`.

- [ ] **Step 1: Write the failing tests**

```python
def test_each_cause_gets_its_own_threshold():
    ev = [{"lead": "delay_or_replay", "p": 0.99, "truth": "delay_or_replay", "eligible": True}] * 6 \
       + [{"lead": "frozen_or_dropout", "p": 0.99, "truth": "no_fault", "eligible": True}] * 4 \
       + [{"lead": "frozen_or_dropout", "p": 0.99, "truth": "frozen_or_dropout", "eligible": True}] * 2
    out = calibrate_by_cause(ev, limit=0.10, thresholds=[0.95, 0.99], min_closures=5)
    assert out["delay_or_replay"]["close_min"] == 0.99 and out["delay_or_replay"]["validated_causes"] == ["delay_or_replay"]
    assert out["frozen_or_dropout"]["close_min"] == 1.0

def test_a_cause_with_too_few_closures_never_closes():
    ev = [{"lead": "sensor_bias", "p": 0.99, "truth": "sensor_bias", "eligible": True}] * 4
    assert calibrate_by_cause(ev, limit=0.10, thresholds=[0.99], min_closures=5)["sensor_bias"]["close_min"] == 1.0
```

- [ ] **Step 2: Run the tests and see them fail** with `NameError: calibrate_by_cause`.
- [ ] **Step 3: Implement `calibrate_by_cause`** by grouping the events by `lead` and calling `calibrate()` on each
  group. In `main()`, record `applied` (the two `(check, outcome)` pairs used in the replay loop), `house_id`, and
  `hard_negative` (`r["type"]` when `r["kind"] == NO_FAULT`, else `None`), and add `"by_cause"` to the output.
- [ ] **Step 4: Run** `services/tests/test_belief_calibration.py`. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(benchmark): the weighing learns a threshold per cause and records its evidence`.

### Task 2: The live weighing reads per-cause thresholds

**Files:**
- Modify: `agent/energymind_agent/case/proposal_builder.py` (`_weighed`, lines 63-87), `agent/configs/policy.yaml`
- Test: `agent/tests/test_builder.py`

**Interfaces:**
- Consumes: the shape of Task 1's `by_cause`.
- Produces: policy key `belief.close_min_by_cause: {cause: threshold}`, default `{}`. `_weighed` uses
  `close_min_by_cause.get(lead, close_min)`, and the result's `close_min` field reports the threshold used.

- [ ] **Step 1: Write the failing tests**
  - `test_a_cause_with_its_own_threshold_closes_at_it`: policy `belief={close_min: 1.0, close_min_by_cause:
    {delay_or_replay: 0.95}, validated_causes: [delay_or_replay], ...}`, belief `{delay_or_replay: 0.97, ...}` above the
    prior → `_weighed(...)["close_min"] == 0.95`.
  - `test_a_cause_without_its_own_threshold_still_never_closes`: same policy, lead `frozen_or_dropout` at 0.999 →
    `None`.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** Replace `close_min` with the per-cause lookup. Keep `close_min >= 1.0` as "never". Add
  `close_min_by_cause: {}` to `policy.yaml` with a comment that Task 7 fills it.
- [ ] **Step 4: Run** `test_builder.py`, `test_policy.py`, `test_triage_belief.py`. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(policy): the weighing may close per cause (none yet: the study decides)`.

### Task 3: A maintenance calendar the feeder can read

**Files:**
- Create: `services/scripts/build_maintenance_calendar.py`
- Modify: `scripts/db/testbed.sql` (new table `testbed.maintenance_calendar`), `scripts/db/load_testbed.py`,
  `services/energymind_services/data/feeder_data.py`, the Postgres source in `services/energymind_services/data/sources.py`
- Test: `services/tests/test_testbed_build.py`, `services/tests/test_upload.py`

**Interfaces:**
- Produces: the CSV `services/data/work/operations/maintenance_calendar.csv` with columns
  `ref,house_id,start,end,kind`. `kind` is `"comms"`. Times are naive local time.
- Produces: `FeederData.maintenance(house: str, start: pd.Timestamp, end: pd.Timestamp) -> list[dict] | None`. It
  returns `None` when the site has no calendar, `[]` when none overlaps, and otherwise the overlapping rows. The overlap
  is computed after localising the calendar to `cfg["grid"]["timezone"]`.
- Produces: table `testbed.maintenance_calendar(ref text, house_id text, start_ts timestamptz, end_ts timestamptz, kind text)`,
  readable by `em_app`.

- [ ] **Step 1: Write the failing tests**
  - `test_the_calendar_holds_only_planned_comms_maintenance`: build from a fixture `hard_negatives.csv` with one
    `hn_comms_maintenance` row (houses `house_02;house_05`) and one `hn_cloud_passage` row → 2 rows, both `kind == "comms"`.
  - `test_the_calendar_never_reads_fault_labels`: the builder's source text does not contain `anomaly_events` or
    `testbed_truth`.
  - `test_overlap_is_computed_in_the_grid_time_zone`: a calendar row 10:00-12:00 local, a tz-aware query 11:00-11:15
    local → one row. A query at 12:15 → `[]`.
  - `test_a_site_without_a_calendar_says_so`: in `test_upload.py`, `FeederData.maintenance(...) is None`.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement** the builder (it reads `<v4>/2_labels/hard_negatives.csv`, keeps
  `label == "hn_comms_maintenance"`, one row per house). Then the table and loader, and `FeederData.maintenance`
  (the CSV for the file view, the table for the Postgres view, `None` when absent).
- [ ] **Step 4: Run the two test files.** Expected: PASS. Reload the testbed (`python scripts/db/load_testbed.py`) and
  check `select count(*) from testbed.maintenance_calendar` > 0.
- [ ] **Step 5: Commit** with `feat(data): a planned-maintenance calendar, an operational record kept apart from the truth`.

### Task 4: A `maintenance_window` feeder check

**Files:**
- Modify: `services/energymind_services/feeder/checks.py` (`STATS`, `decide`),
  `services/energymind_services/feeder/service.py` (`LOCAL_CHECKS`, capabilities),
  `agent/configs/reasoning.yaml` (a `checks.maintenance_window` entry with `lineage: independent` and no effects until
  Task 5), `agent/energymind_agent/harness/toolset.py` (the `run_check` description lists it),
  `agent/platform-web/src/lib/words.ts` (`checkName`), `agent/platform-web/src/components/CaseParts.tsx` (`OUTCOME`)
- Test: `services/tests/test_feeder_service.py`, `services/tests/test_checks_store_mode.py`

**Interfaces:**
- Consumes: `FeederData.maintenance` (Task 3).
- Produces: check id `maintenance_window`, with outcomes `planned_maintenance` | `no_planned_maintenance` |
  `unsupported`. Lineage tag `calendar:<house_id>`.

- [ ] **Step 1: Write the failing tests**
  - `test_a_window_inside_planned_work_reads_planned_maintenance` → outcome `planned_maintenance`, supported.
  - `test_a_window_outside_planned_work_reads_no_planned_maintenance`.
  - `test_without_a_calendar_the_check_is_unsupported_and_says_why`: the note equals
    `"no maintenance calendar for this site"`.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement** `stat_maintenance(ctx) -> dict | None` (`None` when `maintenance()` is `None`;
  `stat = 1.0` if any overlap, else `0.0`). In `decide`, `stat > 0` → `planned_maintenance`, else
  `no_planned_maintenance`; with no calendar, `unsupported` with the note above (not the generic note). Register it in
  `LOCAL_CHECKS` and the capabilities, offered only where `maintenance()` is not `None`. Add the screen sentences:
  `planned_maintenance`: "Planned maintenance was under way on this house's link: a silent meter is expected.";
  `no_planned_maintenance`: "No planned maintenance at that time."
- [ ] **Step 4: Run** the two service test files and `agent/tests/test_check_eliminations.py`. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(feeder): a maintenance_window check, read from the planned-work calendar`.

### Task 5: Measure the new evidence on v4, hard negatives included

**Files:**
- Modify: `services/energymind_services/benchmark/check_power.py` (`EXPECTED` gains `maintenance_window`; the labelled
  run includes the hard negatives for every check),
  `agent/scripts/import_check_power.py` (only if the new check needs a mapping), `agent/configs/check_power.yaml`
  (regenerated), `agent/configs/reasoning.yaml` (effects backed by the counts)
- Create: `results/services/check_power_v4.json` (regenerated)
- Test: `agent/tests/test_check_eliminations.py`, `services/tests/test_belief_calibration.py`

**Interfaces:**
- Produces: `check_power.yaml` rows for `maintenance_window`, and for `neighbour_pv_consistency` re-measured on v4
  (today its `definite_rate_source` is the v3 `check_power.json`).
- Produces: `reasoning.yaml` effects. `planned_maintenance` **supports** `no_fault`; it eliminates nothing.

- [ ] **Step 1: Write the failing test** `test_planned_maintenance_never_eliminates_a_meter_fault` (in
  `test_check_eliminations.py`): the `maintenance_window` effects have no `eliminates` key.
- [ ] **Step 2: Run the study.** `EMS_DATASET_CONFIG=<the v4 dataset config> python -m energymind_services.benchmark.check_power --labels v3`
  (`v3` is the option name for the labelled-events path; with the v4 config it writes `check_power_v4.json`), then `python agent/scripts/import_check_power.py`. Check in the JSON how many real
  `frozen_or_dropout` events read `planned_maintenance`; that count goes into the reasoning comment. Check also
  `neighbour_pv_consistency` on `hn_cloud_passage` rows, which Task 6 needs.
- [ ] **Step 3: Write the effects** from the counts, each with a `# MEASURED <date>: <count> of <n>` comment, as the
  existing entries do.
- [ ] **Step 4: Run** `test_check_eliminations.py` and the agent's belief tests (`test_belief.py`,
  `test_belief_engine.py`). Expected: PASS.
- [ ] **Step 5: Commit** with `feat(evidence): the maintenance calendar and the neighbour PV check measured on v4`.

### Task 6: A replay on a PV house in daylight closes only after the neighbour PV check answered

**Files:**
- Modify: `agent/configs/policy.yaml` (`belief.close_requires`), `agent/energymind_agent/case/proposal_builder.py`
  (`_weighed` gains `answered: set[str]`), the caller that passes the answered checks,
  `services/energymind_services/benchmark/belief_calibration.py` (the same precondition in the replay)
- Test: `agent/tests/test_builder.py`, `services/tests/test_belief_calibration.py`

**Interfaces:**
- Produces: policy `belief.close_requires: {delay_or_replay: [neighbour_pv_consistency]}`. A requirement holds when the
  check gave a supported answer, **or** when it is not offered for that node and window (no PV neighbour or no
  daylight: the capability says so). If it was offered but was not run, or came back unsupported, the case does not
  close.
- Produces: `_weighed(..., answered: set[str] = frozenset(), offered: set[str] = frozenset())`.

- [ ] **Step 1: Decide from Task 5's data.** If `neighbour_pv_consistency` reads `pv_ramp_shared` on the cloud hard
  negatives, the precondition is the fix. If it does not, record why in the plan's notes, and leave
  `close_requires: {}` with that reason as a comment. Either way the precondition code ships, because it is policy-driven.
- [ ] **Step 2: Write the failing tests**
  - `test_a_replay_on_a_pv_house_does_not_close_before_the_pv_check_answered`
  - `test_a_replay_where_no_pv_check_is_offered_may_close`
  - `test_the_replay_study_applies_the_same_precondition`: a replayed event leading with `delay_or_replay` whose
    `applied` lacks the PV check while the check was offered → `eligible is False`.
- [ ] **Step 3: Implement** in `_weighed` and in the study's `eligible` expression.
- [ ] **Step 4: Run** both test files. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(policy): a replay on a PV house closes only once the neighbours' panels were asked`.

### Task 7: Re-run the weighing and set policy-1.6 from it

**Files:**
- Modify: `results/agent/belief_calibration.json` (regenerated), `agent/configs/policy.yaml` (`version: "policy-1.6"`,
  `close_min_by_cause`, `validated_causes`, `source` sha), `agent/tests/test_config_pins.py` (the new pins),
  `paper/check_numbers.py`, `paper/NUMBERS.md`
- Create: `results/agent/belief_calibration_cov08.json`

- [ ] **Step 1: Run the study twice:**
  `python -m energymind_services.benchmark.belief_calibration --limit 0.10 --min-closures 5` with the full calendar, and
  again with `--calendar-coverage 0.8 --out ../results/agent/belief_calibration_cov08.json`. (Add `--calendar-coverage`
  in this step: before the checks run, it drops a seeded 20 % of the calendar rows.)
- [ ] **Step 2: Set the policy.** A cause gets a `close_min_by_cause` entry only if it is within the limit in **both**
  runs; use the higher of its two thresholds. Write the measured counts in the policy comment, as the existing comment
  does. If no cause qualifies, keep `{}` and write why.
- [ ] **Step 3: Run** `test_config_pins.py` and update the pins to the new file hashes. Run `paper/check_numbers.py`
  after adding the new numbers. Expected: OK.
- [ ] **Step 4: Run the full agent suite** in the background. Expected: all pass.
- [ ] **Step 5: Commit** with `feat(policy): policy-1.6 - per-cause closing measured with the maintenance calendar`.

## Part B: shrink the queue

### Task 8: Measure quiet-case triage

**Files:**
- Create: `services/energymind_services/benchmark/quiet_triage.py`, `results/agent/quiet_triage.json`
- Test: `services/tests/test_quiet_triage.py`

**Interfaces:**
- Produces: `quiet(v: dict, *, law_violated: bool, raised: bool, falsified_p: float, policy: dict) -> bool`, a pure
  predicate. It is True when the detector confidence is `< policy["thresholds"]["advisory_min"]` (0.70), no law is
  violated, no answer raised any fault cause above the detector's start (`raised`), and
  `falsified_p < policy["belief"]["falsified_alert"]`.
- Produces: the report `{quiet_cases, all_cases, missed: {grid_or_asset: n, measurement: n}, pass: bool}`. It passes
  only if `missed.grid_or_asset == 0` and `missed.measurement / quiet_cases <= 0.10`.

- [ ] **Step 1: Write the failing tests** for `quiet` (one per condition, flipping each one) and for the pass rule
  (`grid_or_asset=1` fails; `measurement` at 1 in 10 passes and 2 in 10 fails).
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** Replay over the same held-out records as `belief_calibration.main()`: import its record
  builders, do not copy them.
- [ ] **Step 4: Run the tests (PASS), then the study.** Write the JSON.
- [ ] **Step 5: Commit** with `feat(benchmark): quiet-case triage measured on held-out events and hard negatives`.

### Task 9: Quiet cases go to a review list

**Files:**
- Modify: `agent/configs/policy.yaml` (`triage: {quiet_review: {enabled: <Task 8's pass>, source: <sha>}}`),
  `agent/energymind_agent/case/proposal_builder.py` (`select_actions`), `contracts/energymind_contracts/proposal.py`
  (`EscalationReason.QUIET_REVIEW = "quiet_review"`), the contract schemas,
  `agent/energymind_agent/service/platform.py` (`/v1/platform/incidents` rows gain `review_list: bool`),
  `agent/platform-web/src/app/(app)/steg/cases/page.tsx` (a "Review list" filter), `agent/configs/locales/*.yaml`
  (the rationale)
- Test: `agent/tests/test_builder.py`, `agent/tests/test_platform.py`

**Interfaces:**
- Consumes: Task 8's `quiet` predicate. Move it to `agent/energymind_agent/case/triage.py` so both the agent and the
  benchmark import it from there (the benchmark imports the agent's modules already).
- Produces: when `quiet_review.enabled` and `quiet(...)`, the plan holds `flag_sample` only, with
  `escalation_reason="quiet_review"`. The investigation ends with nothing pending, and the platform marks it
  `review_list: true`.

- [ ] **Step 1: Write the failing tests**
  - `test_a_quiet_case_is_flagged_and_goes_to_the_review_list`
  - `test_quiet_review_switched_off_changes_nothing`
  - `test_a_quiet_case_repeating_on_one_house_still_gets_an_inspection`: `repeat_count=3` with confidence 0.6 →
    `request_inspection` is still proposed (the under-trust guard wins).
  - `test_a_physical_event_label_is_never_quiet`.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** The quiet branch goes after the under-trust guard, so the guard keeps priority. Regenerate
  the schemas as the Global Constraints say. On the Cases page, add the filter chip "Review list" with the note "Quiet
  cases: flagged, nothing found, a person looks once a day".
- [ ] **Step 4: Run** the tests, `npx tsc`, and the web build. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(triage): quiet cases are flagged and listed for daily review, not queued for approval`.

## Part C: earn automation from operators' decisions

### Task 10: Shadow mode

**Files:**
- Create: `agent/configs/policy_shadow.yaml`, `agent/energymind_agent/service/shadow.py`
- Modify: `agent/energymind_agent/service/operator.py` (`decide` records a shadow row after a successful approval call),
  `agent/energymind_agent/service/platform.py` (`GET /v1/platform/shadow`),
  `agent/platform-web/src/app/(app)/steg/lab/page.tsx` (a "Shadow rules" card), `agent/platform-web/src/lib/types.ts`
- Test: `agent/tests/test_shadow.py`

**Interfaces:**
- Produces: `policy_shadow.yaml`, a list of candidate rules `{id, cause, close_min}`. The first candidates are
  Task 7's causes that were *not* validated, at 0.95.
- Produces: `shadow.record(store, investigation: dict, action: str, human: str) -> None`, which appends
  `{rule_id, investigation_id, ai_would: "close"|"escalate", human: "approved"|"rejected"|"overridden"}` to the audit
  as `type: "shadow_outcome"` (hash-chained, nothing new to secure).
- Produces: `shadow.summary(audit_rows) -> list[{rule_id, n, agree, agreement, promotable}]`, where
  `promotable = n >= 30 and agreement >= 0.90`. **Promotion is never automatic**: a person edits `policy.yaml`.
- An AI "close" agrees with a human `approved` of the flag-only outcome, or with a `rejected` inspection. Write this
  mapping as a table in `shadow.py`.

- [ ] **Step 1: Write the failing tests** for `record` (one audit row, correct fields), for `summary` (29 agreeing
  decisions → not promotable; 30 with 27 agreeing → promotable; 30 with 26 → not), and
  `test_the_endpoint_needs_the_operator_key`.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** On the card, show per rule: decisions, agreement %, and "ready for a governance decision"
  when promotable.
- [ ] **Step 4: Run** the tests and the web build. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(governance): shadow rules - what the AI would have done, next to each human decision`.

## Part D: cheaper approvals

### Task 11: Batch approval of similar, safe actions

**Files:**
- Modify: `agent/energymind_agent/service/operator.py` (`POST /v1/operator/decisions:batch`, reusing the single
  `decide` path per item), `agent/configs/policy.yaml` (`batch: {max_items: 20}`),
  `agent/platform-web/src/app/(app)/steg/cases/page.tsx` (group the awaiting actions by kind, with "Approve all N")
- Test: `agent/tests/test_operator.py`

**Interfaces:**
- Produces: `POST /v1/operator/decisions:batch` with body `{decision: "approved"|"rejected", reason: str,
  items: [{investigation_id, action_hash}]}` → `{results: [{investigation_id, action_hash, status, detail}]}`.
- A batch is refused (422, nothing applied) if any item's action has `mutates_asset: true`, is a policy-1.5 field
  action, or belongs to a case whose belief has `falsified_reporting >= falsified_alert`, or if there are more than
  `max_items` items. Otherwise each item goes through the existing single-decision code. A stale item gets its own
  `409` in `results`, and the others proceed.

- [ ] **Step 1: Write the failing tests**
  - `test_a_batch_of_inspections_is_approved_item_by_item`
  - `test_a_stale_item_fails_alone`
  - `test_a_batch_with_a_physical_action_is_refused_whole`
  - `test_a_batch_on_a_falsified_suspect_is_refused_whole`
  - `test_a_batch_over_the_size_limit_is_refused`
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** Refactor the body of `decide` into `_decide_one(d, key) -> dict` (status and detail), and
  have both endpoints call it. In the UI, the button lists what will be approved; a rejection needs a reason, as today.
- [ ] **Step 4: Run** the tests and the web build. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(operator): approve similar safe actions as one batch, each still checked on its own`.

## Closing

### Task 12: Reports, live check, handoff

**Files:**
- Modify: `docs/report/workflow-and-escalation.md`, `docs/architecture/EnergyMind_Architecture.html` and its PDF
  (Goal 3: per-cause closing, the calendar, quiet triage, shadow mode, batch), `paper/main.tex` and `paper/main.pdf`
  (numbers through `check_numbers.py`), `README.md` (policy version), a new handoff
  `docs/handoff/<date>-session-5-HANDOFF.md`

- [ ] **Step 1:** Write the docs with the measured numbers from Tasks 5, 7 and 8, including any rule that shipped
  switched off and why.
- [ ] **Step 2:** Re-render the architecture PDF (`.superpowers/sdd/sunny-twirling-bumblebee-of-*/build_arch.py`) and
  compile the paper (`C:\Users\sahra\tools\tectonic\tectonic.exe -X compile main.tex`). Check the page counts: about 35
  for the PDF, 7 to 8 for the paper.
- [ ] **Step 3:** Run the full suites (services, knowledge, agent, contracts) and record the counts.
- [ ] **Step 4:** Restart the stack on this worktree and open the Cases page: the review list, the batch approval
  buttons, and a case where `maintenance_window` ran. Take screenshots with `shoot.mjs`.
- [ ] **Step 5: Commit** the docs and the handoff. **Ask the user before any push.**
