# EnergyMind – improved XGBoost detector (`improve_xgb`)

**What it is:** v4's XGBoost, improved step by step on validation only. The changes are:
- duration and dynamics features;
- loss and class weights;
- Optuna tuning;
- temperature calibration;
- an optional "review" band.

Every number (validation only so far; the test blocks are not read yet) is in `improve_xgb/RESULTS_validation.md`.

**Input:** the same as v4. That is ONE house's meter, plus the transformer meter, plus the two reference inputs (second meter and roof sensor).

**Output:** the same 14 labels as v3 and v4, with the same names and order. For every 15-minute step you get:
- one probability per label;
- one alarm (0 or 1) per label.

Nothing in `energymind_v3/` or `energymind_v4/` is modified. Their data are only read.

## Files

| File | Role |
|---|---|
| `../models/final.joblib` | The ONE model: a single XGBoost, the 148 feature names in order, the 14 thresholds (tuned on validation), the optional review band |
| `energymind_xgb.py` | Library (`Detector`) plus the command line for manual tests |
| `../scripts/features_lib.py`, `../scripts/dur_features.py` | Feature computation (v4's features plus the causal duration features) |
| `out/` | The CSV files written by the manual tests |

Requirements: Python 3.10 or newer, xgboost 3.2, scikit-learn 1.8, pandas 2.3, numpy and joblib. These are the versions used to train the model.

## Use it in code (for the teammate)

```python
import sys; sys.path.insert(0, "improve_xgb/deliverable")
from energymind_xgb import Detector

det = Detector()                     # loads improve_xgb/models/final.joblib
out = det.run_house("house_05")      # whole year, one row per 15-minute step
# columns: timestamp, P_<label> x14, ALARM_<label> x14, any_alarm, review
```

To score your own data (same columns as `energymind_v4/data/02_injected/measured/house_XX.parquet`), do this:

```python
X = det.featurize("house_05", m, tm, refs)   # m = meter, tm = transformer, refs = reference inputs
out = det.predict_X(X)
```

Notes:
- **Give at least 21 days of history before the period you want to read.** Some features compare a step with the same time of day over the previous 14 to 20 days.
- The features are **causal**: a step's value only uses past steps of the same house. You can therefore run the detector in real time.
- An alarm means `P_label >= threshold_label`. Several labels can fire at the same time (multi-label).
- `review = 1` means the strongest label is very close to its threshold. In that case, send the step to a human instead of deciding automatically. It is optional.

## Manual tests: step by step

Open a terminal in `improve_xgb/deliverable/`.

### 0. Check that it loads
```bash
python energymind_xgb.py events --split test --n 5
```
You should see 5 test events: id, label, house, start, end, difficulty, SNR.

### 1. Test on real events from the TEST set (never seen in training or tuning)
List the events of one type:
```bash
python energymind_xgb.py events --split test --label meter_dropout
python energymind_xgb.py events --split test --label transformer_overload
python energymind_xgb.py events --split test --label falsified_under_report
```
Then check one event by its id:
```bash
python energymind_xgb.py check --event <event_id>
```
It prints:
- **TRUE labels**: what was really injected in that window (6 h before to 6 h after the event);
- **MODEL alarms**: what the model detects, with start, end, number of steps and maximum probability.

What to note for each event:

| Check | Pass if |
|---|---|
| Detected? | At least one alarm with the **right label** overlaps the true event |
| Right type? | The alarm's label equals the true label. Another label means "detected, wrong type" |
| Delay | Time from the true start to the first correct alarm |
| Extra alarms | No alarm in the 6 h before or after the event |

Tip: try every difficulty level (column `difficulty`: hard / medium / easy). "hard" events have an amplitude below 5× the noise floor, so some misses are expected there.

### 2. Test on NORMAL situations that look like faults (hard negatives)
These are normal events. **The model must NOT raise an alarm.**
```bash
python energymind_xgb.py hardneg --kind hn_overload_transient
python energymind_xgb.py hardneg --kind hn_voltage_transient
python energymind_xgb.py hardneg --kind hn_voltage_dip_ok
python energymind_xgb.py hardneg --kind hn_comms_maintenance
python energymind_xgb.py hardneg --kind hn_holiday_absence
python energymind_xgb.py check --event <event_id>
```
Pass if "MODEL alarms" says `(no alarm)`, or only shows alarms that match a TRUE label printed above it.

### 3. Make a fault yourself on a clean period
Use days from the **test blocks** that have no true label and no hard negative (checked by script; the day before and the day after are clean too):

| House | Type | Clean test days |
|---|---|---|
| house_05 | B (no PV) | 2018-02-15, 2018-02-16, 2018-05-11 to 2018-05-14 |
| house_01 | B | 2018-02-16, 2018-05-11, 2018-11-06, 2018-11-11 |
| house_11 | A (PV + battery) | 2018-02-16, 2018-05-12 to 2018-05-14 |
| house_09 | A | 2018-02-16, 2018-11-11 |

First check that the model is quiet on that day:
```bash
python energymind_xgb.py check --house house_05 --start "2018-05-12" --end "2018-05-13"
```
"TRUE labels" must say `(none)`. Write down any alarm: on a clean day, every alarm is a false alarm. Then inject a fault:
```bash
python energymind_xgb.py inject --house house_05 --start "2018-05-12 10:00" --hours 4 --fault dropout
python energymind_xgb.py inject --house house_05 --start "2018-05-12 10:00" --hours 6 --fault frozen
python energymind_xgb.py inject --house house_05 --start "2018-05-12 18:00" --hours 6 --fault under_report --alpha 0.5
python energymind_xgb.py inject --house house_11 --start "2018-05-13 08:00" --hours 8 --fault bias --alpha 0.2
python energymind_xgb.py inject --house house_01 --start "2018-11-06 18:00" --hours 4 --fault zero
```

| `--fault` | What is changed | Label the model should give |
|---|---|---|
| `dropout` | All 22 meter channels set to NaN | `meter_dropout` |
| `frozen` | Every channel stuck at its first value | `meter_frozen` |
| `under_report` | P, Q, S multiplied by alpha | `falsified_under_report` |
| `bias` | I, P, Q, S multiplied by (1+alpha) | `meter_bias_current` |
| `zero` | P, Q, S, I = 0 while the voltage stays | `falsified_under_report` (CT bypass) |

The "TRUE labels" part shows the ORIGINAL labels, which should be `(none)`. Your fault is in "MODEL alarms".

**Make it harder:** use a smaller alpha change (`--alpha 0.9` for under_report, `--alpha 0.03` for bias). Note the amplitude at which the model stops detecting. That gives you a hand-made sensitivity curve, which you can compare with the SNR curve in the report.

### 4. Write your own edit
Copy `out/edit_house_05_dropout.csv`. Change any meter values you want (keep the `timestamp` column and v4's column names). Then run:
```bash
python energymind_xgb.py check --house house_05 --start "2018-05-12" --end "2018-05-13" --edits my_edit.csv
```

### 5. Record your results
For each test, write one line: id or edit, true label, detected (yes/no), label given, delay, extra alarms. Every run also writes the full per-step probabilities to `out/*.csv`, so you can plot them.

## Known limits (measured, see the report)
- `hn_comms_maintenance` versus `meter_dropout`: in the data, both are "the meter sends nothing" with nearly the same duration. Only the hour of day differs. A false alarm here is expected. In real use, a planned-maintenance calendar from the utility would remove it.
- Weak types (low F1 on validation and test): see the per-type table in the report.
