# The 3-minute SYPEN demo

For the demo video and the live pitch. Built on the TSYP14 brief: the jury scores **Technical approach (20)**,
**Prototype functionality & features (10)**, **Live presentation (5)** and **Deliverables (10)**. Every minute
below shows one of the brief's four goals on the working platform, so no goal is left to the slides.

**The story in one line:** the model proposes, the evidence confirms, people decide what matters.

## Before you record (10 minutes ahead)

1. Docker Desktop running.
2. `powershell -ExecutionPolicy Bypass -File scripts\demo.ps1` (the platform in demo mode: the stream clock keeps
   moving while the agent investigates, one step every 10-30 s instead of 120-600 s; for the jury's own run use
   `scripts\up.ps1`).
3. Wait 5 minutes: cases open and close, the Live page fills ("Recently handled by the agent").
4. Browser at http://127.0.0.1:8000/platform/, 1440 px wide or more, zoom 100 %. Record with OBS Studio or the
   Windows Snipping Tool (Win + Shift + R) or the Xbox Game Bar (Win + Alt + R).
5. Keys in `agent/.stack.env`: `OPERATOR_KEY`, `CUSTOMER_KEY_1`, `CUSTOMER_KEY_2`, `TECH_MANAGER_KEY`.

## The script

| Time | Screen | Goal of the brief | What to say |
|---|---|---|---|
| 0:00-0:15 | Sign-in page | Scope | "SYPEN is the trust layer between STEG's smart meters and automated action, on a smart-metered neighbourhood of Tunis: 13 houses, one transformer. Detect, investigate, act." Sign in with the operator key. |
| 0:15-0:45 | **Live neighbourhood**: the map, the Emergencies tile, the Alerts panel | **1 · Anomaly detection, grid event vs data problem** | "Our XGBoost detector scores every house every 15 minutes. Each alert says what the investigation found: a *real grid event* (lightning), a *data problem* (a meter measuring wrong), *client equipment* (a battery), or *handed to a technician* when the data cannot decide. Different answers, different responses." Point at the icons and the red pulse on an emergency. |
| 0:45-1:25 | Click the open alert → **the case** | **2 · Confidence, plain-language explanation, audit log** | "The detector says 87 % confident. The agent does not believe it: it tests the suspicion with the grid's physics laws, the check meter and the neighbours' voltages, then writes what it concluded in plain words. Each step is in this timeline, hash-chained on the server: what was detected, concluded and why. Engineers can open the model's own reasons: SHAP." |
| 1:25-2:00 | **Work orders**: approve one visit; point at a row "sent by the AI agent alone" | **3 · Human-AI escalation** | "The policy, versioned, decides who acts. A reversible step, like flagging readings or sending an inspector, the AI may do alone, and you can cancel it. A repair crew always waits for a person: I approve or reject it here. That answers over-trust and under-trust: the AI is never believed alone, and never blocked when the step is safe." Approve. |
| 2:00-2:30 | Sign out, **client House 02** (solar + battery): *My home*, the solar card, the bell; switch to ع | Impact for the client | "The client sees only their own home, in plain words, in Arabic, French or English. A battery fault is their equipment, not the grid: the AI sends them an SMS. The panels covered 100 % of their home today and saved about 4 TND." |
| 2:30-2:45 | **Noosphere** (operator) or **Security** (technical manager) | **4 · Shared learning, privacy** | "A confirmed case becomes a card other sites can learn from: the anomaly pattern and the calibration, never a house, a name or a time. Cards are signed; a tampered card raises an alert." |
| 2:45-3:00 | **Results** (technical manager) | Evaluation | "Measured in the open, on data the model never trained on: 84 % of anomalous steps raise an alarm, 79 % of alarms are real, and every alarm is settled by the agent in under a minute (median on the page)." End on the SYPEN logo. |

## What to show if asked (5-minute presentation)

- Detector benchmark and anomaly-injection method: `docs/ml/` (PDFs).
- Escalation logic: `docs/report/workflow-and-escalation.md`; actions and value: `docs/report/actions-and-value.md`.
- Collective defence and privacy: `docs/report/privacy-and-cryptography.md`.
- Business scope (bonus point): `docs/report/pilot-plan.md` (12-week pilot, cost of a feeder, what is measured).

## If something goes wrong

- No open alert at the moment: open a case from "Recently handled by the agent"; it shows the same investigation.
- The agent cannot conclude (Groq keys exhausted for the day): the case says so and asks for an inspection. Say it:
  that is the safe minimum, and the policy still decides.
- A page opened before a restart looks stale: reload it.
