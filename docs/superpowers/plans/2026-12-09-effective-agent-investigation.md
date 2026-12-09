# Effective Agent Investigation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The LLM agent finishes more investigations, with fewer wasted turns and tokens, on the same rules that keep it honest. Every gain is measured on v4 against a recorded baseline.

**Architecture:** No new layer. The harness already gives the model a case file, tools and a budget; this plan feeds it the evidence it is missing:
- fix the service links that fail on every run;
- show the house's grid context on the case file;
- tell the model which checks can actually answer.

The LLM still chooses what to look at. A cause still changes status only through a rule in `agent/configs/reasoning.yaml`.

**Tech Stack:** Python 3.12, FastAPI services, LangGraph engine, Groq `openai/gpt-oss-120b`, pytest.

**Spec:** this plan argues from the review and research done on 2026-12-09, summarized in the next section. The measured inputs are:
- `results/agent/ml_impact_agent.json` and its `.runs.json` (5 real events, v3, run 2026-11-26);
- `results/agent/agent_eval.json` (324 simulated scenarios);
- `results/agent/belief_calibration.json`;
- `results/agent/watch_study.json`;
- `results/agent/running_cost.json`.

---

## Why these changes: evidence from our runs and from the literature

What our runs show:
- **Tokens decide the time.** An investigation uses 31–37k tokens. The free tier allows 8k tokens a minute, so a case takes 215–635 s and one died on its deadline. Each turn re-sends the case file, which grows from about 3.1k to 5.7k tokens.
- **The model is not shown what the engine already knows.** Intake loads the node context (`engine/intake.py:139-172`), but the case file (`harness/case_file.py:98-130`) does not show it. The model then spends a turn on `get_node_context`, which returns the same data (`engine/agentic.py:245-252`): 7 such calls in 5 real runs, and again in `results/agent/live_trace.json`.
- **Most checks cannot answer.** `unsupported` is the most frequent check outcome in the real runs (24 times). The model is not told which checks are likely to answer.
- **The same errors on every run:**
  - the late SHAP artifact is refused with 404 "explains no verdict held here" (5 of 5 runs);
  - the law screen times out at 10 s (`infra/config.py:73`, 4 of 5 runs);
  - the evidence lookup returns 404 (5 of 5 runs). `agent/tests/test_own_evidence.py` (2026-11-28) already made that 404 harmless, so the baseline in Task 2 must show which errors are still live.

What the literature says:
- **Bi et al., "Free to Look, Free to Reason" (arXiv 2610.35767, 2026):**
  - Harnesses that let the model choose what to read beat pipelines that prescribe the investigation.
  - More reasoning effort changes accuracy by 2–4 points and multiplies the time by 1.5 to 7.
  - Domain knowledge works best offered to the model as guidance, not fixed into the control flow.
  - This supports our vision: the LLM chooses, and rules only apply results. It also motivates the `reasoning_effort` arm in Task 6.
- **Lu et al., "Beyond Fault Localization" (arXiv 2608.21310, 2026):**
  - Failed RCA trajectories come from *protocol omissions* (decisive evidence never queried) and from *stopping after tool friction*.
  - A Grounder that exposes the available observations gives about +4.5 points. A Verifier before committing gives about +4.1 points.
  - Our `case/remaining.py` ("not finished yet") already plays the Verifier. Task 4 adds the Grounder. Task 3 removes the tool friction.
- **Park et al., "System Optimizations for Cost-Efficient Agent Harnesses" (arXiv 2611.12122, 2026):**
  - Re-reading context is the largest cost of an agent run (up to 73%).
  - Agents use about 27% of tool output.
  - Independent subtasks can run in the same step.
  - This motivates keeping the context line short, and telling the model it may batch free lookups. The loop already allows 3 calls per turn: `agent/configs/agents.yaml:15`.

## Global Constraints

- The LLM chooses tools and argues. A cause's status changes **only** when the engine applies a tool result through `agent/configs/reasoning.yaml`. No task adds a rule that sets a status.
- ADR-6 holds: an outcome eliminates a cause only if the study saw that cause at least 18 times under the check and never saw that outcome (`agent/tests/test_check_eliminations.py`).
- Every number the agent acts on lives in `agent/configs/*.yaml` or `policy.yaml`, never in code.
- Policy stays deny-by-default; only reversible actions are automatic.
- At most 3 approved checks per investigation (report 8.1). This plan does not change that ceiling.
- Never replace the LLM with rules or scripts. A missing key or quota means stop and ask the user for keys.
- Never `git push` unless the user asks for that push.
- Groq free tier: 8k tokens/min, about 5 investigations a day. Tasks 2 and 6 spend real quota, so run them on separate days if needed.
- The agent suite takes more than 10 minutes. Run it in the background with `--ignore=tests/test_live_groq.py --ignore=tests/test_agent_live.py`.

## Review Focus

1. **A node with no context** (`source: verdict_only`): the case file must say plainly that no neighbours or meters are known. It must not print an empty list the model reads as "the house has no neighbours". Test in Task 4.
2. **A large context** (dozens of neighbours, long supply path): the case file is cut at `render_tokens * 4` characters (`case_file.py:130`). The context line must sit in the head, stay under 600 characters, and never push out the causes. Test in Task 4.
3. **A check with no measured table** (not in `check_power.yaml`): its answer chance is unknown. It must be shown without a number, never as 0 %. Test in Task 5.
4. **A baseline run that hits the quota:** those cases count as `agent_unavailable`. Comparisons must use `agent_concluded_only`, and the run must record how many cases were unavailable. Test in Task 1.
5. **An audit with no `agent_turn` lines** (no LLM configured): the effort metrics must be `None`, not 0. Test in Task 1.

---

### Task 1: Measure what an investigation costs

The benchmark scores outcomes but not effort. Add tokens, turns, check outcomes and error kinds per case, all read from the audit trace that `drive()` already stores (`case.trace`).

**Files:**
- Modify: `services/energymind_services/benchmark/ml_impact.py:111-124` (agent row) and `:162-169` (agent summary)
- Test: `services/tests/test_ml_impact.py`

**Interfaces:**
- Produces:
  - `effort(trace: list[dict]) -> dict`, which returns `{"tokens": int | None, "turns": int | None, "checks": int, "unsupported": int, "error_kinds": dict[str, int]}`;
  - agent rows gain those five keys;
  - the agent summary gains `tokens_p50`, `turns_p50`, `unsupported_share` (unsupported / checks over all rows, `None` if no checks) and `error_kinds` (summed).

- [ ] **Step 1: Write the failing tests**

```python
def test_effort_is_read_from_the_agent_trace():
    trace = [
        {"type": "agent_turn", "tokens": 3000, "tool": "get_node_context"},
        {"type": "agent_turn", "tokens": 3500, "tool": "run_check"},
        {"type": "tool_call", "tool": "run_supported_check", "status": "unsupported", "error": "check could not be evaluated"},
        {"type": "tool_call", "tool": "evaluate_laws", "status": "timeout", "error": "POST /v1/laws/evaluate: timeout"},
        {"type": "agent_turn", "tokens": 0, "tool": "submit_proposal"},
    ]
    e = m.effort(trace)
    assert e["tokens"] == 6500 and e["turns"] == 2       # a turn with 0 tokens is a second call of the same reply
    assert e["checks"] == 1 and e["unsupported"] == 1
    assert e["error_kinds"] == {"unsupported": 1, "timeout": 1}


def test_effort_without_an_llm_is_unknown_not_zero():
    e = m.effort([{"type": "tool_call", "tool": "run_supported_check", "status": "ok"}])
    assert e["tokens"] is None and e["turns"] is None and e["checks"] == 1
```

- [ ] **Step 2: Run them to see them fail**

Run: `cd services; python -m pytest tests/test_ml_impact.py -k effort -v`
Expected: FAIL with `AttributeError: module ... has no attribute 'effort'`

- [ ] **Step 3: Implement `effort(trace)`, then call it in `score_events` for each agent row**

Counting rules:
- A turn is an `agent_turn` with `tokens > 0`. Several calls from one reply share its tokens on the first call (`harness/loop.py:102`).
- `error_kinds` counts `tool_call` entries by `status`, for statuses other than `"ok"`.
- In `score_events`, read the trace from `ev["case"]["trace"]` (default `[]`).
- In `summarise`, add the four summary keys under `if arm == "agent":`.

- [ ] **Step 4: Run the tests**

Run: `cd services; python -m pytest tests/test_ml_impact.py -v`
Expected: all PASS

- [ ] **Step 5: Rescore the recorded v3 run, so the old numbers carry effort too**

Run: `cd services; python -m energymind_services.benchmark.ml_impact --rescore --out ../results/agent/ml_impact_agent.json`
Expected: the summary prints `tokens_p50` near 33000 and `unsupported_share` above 0.5. If it does not, the trace field names differ: fix `effort` before going on.

- [ ] **Step 6: Commit**

```bash
git add services/energymind_services/benchmark/ml_impact.py services/tests/test_ml_impact.py results/agent/ml_impact_agent.json
git commit -m "feat(benchmark): the impact study counts tokens, turns, unanswered checks and error kinds"
```

---

### Task 2: Record the v4 baseline (spends Groq quota, no code)

**Files:**
- Create: `results/agent/ml_impact_v4_baseline.json` and `.runs.json` (written by the script)

- [ ] **Step 1: Check that a key is configured**

Run: `cd agent; python -c "from energymind_agent.infra.config import Settings; print(Settings().groq_api_key is not None)"`
Expected: `True`. If it prints `False`, stop and ask the user for keys (`GROQ_API_KEYS`). Do not run the study without the LLM.

- [ ] **Step 2: Run the study on v4**

Find a v4 test-block window first: run `python -m energymind_services.benchmark.detector_eval` and read the test blocks it reports. Use the window that holds the most labelled events.

Run (PowerShell):

```
cd agent
$env:EM_STACK_DATASET_CONFIG="configs/dataset_v4.yaml"
.venv\Scripts\python scripts\ml_impact_e2e.py --from <start> --to <end> --limit 5 --out ..\results\agent\ml_impact_v4_baseline.json
```

Expected: a printed summary with `agent_concluded` ≥ 3. If more than 2 cases are `agent_unavailable`, the quota ran out: rerun the next day, adding `--skip` for the events already done.

- [ ] **Step 3: Write down which errors are still live**

Read `summary.agent.error_kinds` and the `errors` of each event in the `.runs.json`. For each of the three error classes (SHAP artifact 404, law screen timeout, evidence 404), record whether it still appears. Task 3 fixes only the classes that do.

- [ ] **Step 4: Commit**

```bash
git add results/agent/ml_impact_v4_baseline.json results/agent/ml_impact_v4_baseline.runs.json
git commit -m "results(agent): v4 baseline of the impact study before the harness changes"
```

---

### Task 3: Fix the service links that still fail in the baseline

Use superpowers:systematic-debugging for each sub-task: find the root cause before changing code. Skip a sub-task the baseline shows is gone.

**Files:**
- 3a: `services/energymind_services/detector/handover.py:142-155`, `agent/energymind_agent/coordination/coordinator.py:323-347`. Test: `agent/tests/test_attributions.py`
- 3b: `services/energymind_services/feeder/service.py` (method `laws`), `agent/energymind_agent/infra/config.py:73`. Test: `services/tests/test_feeder_service.py`

**3a: the late SHAP artifact is refused**

Since the newest verdict now carries its explanation inline (`handover.py:151-152`), the separate `post_artifact` call is refused for every event. `explains()` (`coordinator.py:330-333`) matches on node, `model_run_id` and `input_hash == content_hash`. The verdict is time-shifted before it is sent (`handover.py:149-150`), so its content hash may no longer equal the artifact's `input_hash`.

- [ ] **Step 1: Write the failing test** `test_an_artifact_sent_after_its_shifted_verdict_is_accepted` in `agent/tests/test_attributions.py`. Build the verdict exactly as `replay()` sends it (shifted start and end), and the artifact as `explain()` builds it. Ingest the verdict, then call `attach_attribution(artifact)`. Assert that the result equals the incident id.
- [ ] **Step 2: Run it and confirm it fails for the reason above.** If it passes, the cause is elsewhere: trace one real 404 from the baseline `.runs.json` before writing any fix.
- [ ] **Step 3: Fix the root cause in one place.** Either the artifact's `input_hash` is computed from the verdict as sent, or `replay()` stops posting artifacts it already put inline. Choose the one that keeps `attach_attribution` strict for real late artifacts (`agent/tests/test_operator.py:87` must still get 404).
- [ ] **Step 4: Run** `cd agent; python -m pytest tests/test_attributions.py tests/test_operator.py -v`. Expected: PASS.
- [ ] **Step 5: Commit** `fix(handover): a late explanation matches the verdict as it was sent`

**3b: the law screen times out at 10 s**

- [ ] **Step 1: Measure.** On the stack started by Task 2's script, time `POST /v1/laws/evaluate` for each baseline event: add timing around `service.laws(req)` in a scratch script, not in the service. Record p50 and max.
- [ ] **Step 2: If the max is under 10 s**, the timeouts came from v3. Record that and skip to Step 5.
- [ ] **Step 3: If it is over 10 s, find the slow part** (profile `service.laws` with `cProfile` on one baseline request). Write a test in `services/tests/test_feeder_service.py` that pins the fix's behaviour, for example "a second law request on the same mount does not reload the readings". Do not just raise `http_timeout_s`: a slow law screen also slows every investigation.
- [ ] **Step 4: Run** `cd services; python -m pytest tests/test_feeder_service.py -v`. Expected: PASS.
- [ ] **Step 5: Commit** `fix(feeder): the law screen answers within the agent's timeout` (or a results note if nothing changed)

---

### Task 4: Show the house's grid context on the case file (the Grounder)

**Files:**
- Modify: `agent/energymind_agent/harness/case_file.py:98-112`
- Modify: `agent/energymind_agent/llm/prompts/investigator.md` (one paragraph)
- Modify: `agent/tests/test_agent_live.py:23-40` (wire the fake grid, write to `tmp_path`)
- Test: `agent/tests/test_harness.py`

**Interfaces:**
- Consumes:
  - `_ctx_summary(ctx: c.NodeContext, *, top_neighbours: int) -> dict` from `engine/agentic.py:34`. Import it inside the function, as `_weighs` does, to avoid an import cycle.
  - `state["context"]` and `state["context_source"]`, set by intake (`engine/intake.py:162`).
- Produces: `CaseFile._context(state: dict) -> str`, rendered as section `## The house on the grid` in the head, right after the incident brief.

- [ ] **Step 1: Write the failing tests** in `agent/tests/test_harness.py`

```python
def test_the_case_file_shows_the_context_intake_already_has():
    ctx = c.NodeContext(asset=c.NodeAsset(asset_id="H12", asset_type="house"), ...)  # own meter H12-M (v), boundary TR1-M, neighbours H11, H13 independent
    text = CaseFile(incident_id="I-1", brief={"node_id": "H12"}).render(
        {"context": ctx.model_dump(mode="json"), "context_source": "node_context"}, 2500)
    head = text.split("## Tool results")[0]
    assert "## The house on the grid" in head
    assert "H11" in head and "H13" in head and "TR1-M" in head and "independent" in head


def test_a_verdict_only_context_says_nothing_is_known():
    ctx = from_verdict(verdict())
    text = CaseFile(incident_id="I-1", brief={}).render(
        {"context": ctx.model_dump(mode="json"), "context_source": "verdict_only"}, 2500)
    assert "no grid context" in text and "neighbours: none" not in text


def test_a_large_context_stays_short_and_keeps_the_causes():
    # 40 neighbours, 10 supply-path branches
    text = CaseFile(incident_id="I-1", brief={}).render(
        {"context": big.model_dump(mode="json"), "context_source": "node_context",
         "hyps": [{"kind": "sensor_bias", "status": "open"}]}, 2500)
    section = text.split("## The house on the grid")[1].split("##")[0]
    assert len(section) <= 600 and "sensor_bias: open" in text
```

Build the `NodeContext` fixtures with the constructors the existing tests use (`agent/tests/test_any_input.py:14-120`).

- [ ] **Step 2: Run them to see them fail**

Run: `cd agent; python -m pytest tests/test_harness.py -k "context" -v`
Expected: FAIL (no such section)

- [ ] **Step 3: Implement `_context`**

Write one compact line built from `_ctx_summary`:
- the asset type and feeder;
- the own meter and its channels;
- the upstream (boundary) meter;
- the first 6 neighbours, each as `id (independent)`, plus `+N more`.

For `verdict_only` (or no context), write: `only the alarm is known: no grid context (no meters, no neighbours) was available`. Truncate the line to 600 characters.

- [ ] **Step 4: Add the prompt paragraph** to `investigator.md`, in its own words:
  - the house's grid context is already on the case file, so do not ask for it again;
  - context and data lookups cost no diagnostic;
  - independent lookups may be sent together in one turn (up to 3).

- [ ] **Step 5: Make the live test honest**
  - In `test_agent_live.py`, build the engine with `grid=FakeGrid()`, as `test_own_evidence.py:26` does, so the model sees the fake world's neighbours.
  - Write the trace to `tmp_path / "live_trace.json"` instead of `results/`.
  - Restore the committed trace: `git checkout -- results/agent/live_trace.json`.

- [ ] **Step 6: Run** `cd agent; python -m pytest tests/test_harness.py tests/test_model_lead.py tests/test_belief_engine.py -v`. Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add agent/energymind_agent/harness/case_file.py agent/energymind_agent/llm/prompts/investigator.md agent/tests/test_harness.py agent/tests/test_agent_live.py
git commit -m "feat(harness): the case file shows the house's grid context; the model stops asking for it"
```

---

### Task 5: Tell the model how likely each check is to answer

`unsupported` is a measured outcome in `agent/configs/check_power.yaml`. For example, `neighbour_voltage_consistency` answers `unsupported` for 50 of the grid voltage events and 927 of the no-fault windows in the study. So the weighing can already compute the chance that a check answers, given the current belief. Showing it lets the model skip checks that will not answer. The 3-check ceiling and the budget accounting do not change.

**Files:**
- Modify: `agent/energymind_agent/case/belief.py` (add one function, export it in `__all__`)
- Modify: `agent/energymind_agent/harness/case_file.py:59-69` (`_budget`)
- Test: `agent/tests/test_belief_engine.py`

**Interfaces:**
- Produces: `answer_chance(belief: dict[str, float], check: str, channel: str | None, *, alpha: float, tables: dict | None = None) -> float | None`. This is 1 − P(`unsupported` | belief), with P computed the way `best_checks` computes `p_o` (`belief.py:130-132`). It returns `None` when the check has no table.

- [ ] **Step 1: Write the failing tests**

```python
TABLES = {"neighbour_voltage_consistency": {
    "neighbours_normal": {"sensor_bias:v": 9, "none:v": 73},
    "unsupported": {"sensor_bias:v": 1, "none:v": 927}}}


def test_a_check_that_rarely_answers_for_the_likely_cause_shows_a_low_chance():
    low = answer_chance({"no_fault": 0.9, "sensor_bias": 0.1}, "neighbour_voltage_consistency", "v",
                        alpha=1.0, tables=TABLES)
    high = answer_chance({"no_fault": 0.1, "sensor_bias": 0.9}, "neighbour_voltage_consistency", "v",
                         alpha=1.0, tables=TABLES)
    assert low < 0.2 < 0.7 < high


def test_a_check_without_a_measured_table_has_no_chance_shown():
    assert answer_chance({"no_fault": 1.0}, "phase_balance", "p", alpha=1.0, tables=TABLES) is None
    text = CaseFile(incident_id="I-1", brief={}).render(
        {"belief": {"no_fault": 1.0}, "supported_checks": ["phase_balance"], "checks_used": 0, "max_checks": 3}, 2500)
    assert "phase_balance" in text and "phase_balance (0" not in text
```

The cell names (`none:v`, `sensor_bias:v`) must match what `_cell` resolves for the belief keys. If `NO_FAULT`'s key differs from `"no_fault"`, use the constant from `belief.py`.

- [ ] **Step 2: Run them to see them fail**

Run: `cd agent; python -m pytest tests/test_belief_engine.py -k chance -v`
Expected: FAIL with `ImportError: cannot import name 'answer_chance'`

- [ ] **Step 3: Implement `answer_chance`, and show it in `_budget`**
  - Write each supported check as `frozen_run (answers ~90 %)`, or the bare name when the chance is `None`.
  - Take `alpha` from `default_config().investigation.belief_alpha`, as `_weighs` does.
  - Use `state.get("case_channel")` as the channel.

- [ ] **Step 4: Run** `cd agent; python -m pytest tests/test_belief_engine.py tests/test_harness.py tests/test_check_eliminations.py -v`. Expected: PASS.

- [ ] **Step 5: Commit** `feat(harness): each supported check shows how likely it is to answer here`

> **Decision left to the user (not in this plan):** whether an `unsupported` answer should stop costing one of the 3 checks. The gateway already refunds a failed call (`infra/gateway.py:103-107`), but `unsupported` is weighed as evidence, so refunding it changes what report 8.1's "three approved checks" means. Revisit after Task 6 if the unsupported share stays above 0.5.

---

### Task 6: Re-measure on v4 and compare (spends Groq quota)

**Files:**
- Create: `results/agent/ml_impact_v4_after.json` (+ `.runs.json`)
- Create (only if Step 3 runs): `results/agent/ml_impact_v4_after_low.json` (+ `.runs.json`)
- Create: `results/agent/harness_effect_v4.md`

- [ ] **Step 1: Run the same window as Task 2, with the same `--limit`**, writing `ml_impact_v4_after.json`. Use the same commands as Task 2 Step 2.

- [ ] **Step 2: Compare** baseline and after on `agent_concluded_only`. Expected direction:
  - `tokens_p50` down by at least one turn's worth (about 3–4k);
  - `turns_p50` down by at least 1;
  - `unsupported_share` down;
  - `error_kinds` without the classes Task 3 fixed;
  - `true_cause_supported` and `wrong_repairs` no worse.

  If `wrong_repairs` rises, stop and report: that is a safety regression, not a trade-off.

- [ ] **Step 3: Reasoning-effort arm, if quota allows.** Set `llm.reasoning_effort: low` in `agent/configs/agent.yaml`. Rerun the same window into `ml_impact_v4_after_low.json`. Keep `low` only if `true_cause_supported` is unchanged and tokens fall. Bi et al. report that effort moves accuracy by a few points at most.

- [ ] **Step 4: Write `harness_effect_v4.md`**:
  - a table of the metrics per run (baseline, after, after-low);
  - the sample size (5 events), stated as such;
  - one line per change saying what it moved.

  Do not claim a gain the numbers do not show.

- [ ] **Step 5: Commit** results, the note and any `agent.yaml` change. Ask before any push.

---

## Self-review notes

- Coverage: the four steps of the suggested order map to Tasks 3 (links), 4 (context), 5 (unanswerable checks) and 6 (re-measure). Tasks 1–2 exist so that Task 6 has a baseline.
- The `unsupported` refund was deliberately left out (see the decision under Task 5). The 3-check ceiling stays.
- No task lets the LLM set a status, adds an elimination rule, or hardcodes a threshold.
