# Realistic testbed rate, the live operator screen, and the dynamic map

Date: 2026-12-08. Asked by the user after seeing the platform on the stream: "in Tunisian conditions not all anomalies
come at the same time, maybe one a week: research and rebuild the test data"; bring the functions of the screenshots in
`Downloads/cap` into the STEG operator's first screen; make the map dynamic (auto zoom on opening, choose any Tunisian
region by hovering, only our neighbourhood is live, a search bar to choose the region to control).

## Why

The jury testbed is cut from v4's test blocks, which were built to TRAIN a detector: 1,796 labelled events over 13
houses and 8 test weeks (about 2.5 events per house per day), and five of the eight scenarios fall in the same ten days
of August. On the stream the whole neighbourhood turns red within hours. That is not what a Tunisian low-voltage feeder
looks like, and it hides the product: a jury should see a quiet feeder, one problem arriving, and the agent handling it.

## What the research says (sources in the commit and the handoff)

- Meter faults: about 1 % of a mature smart-meter fleet per year (Sensus, Duffner; Kamstrup 0.25 % returns).
- Fraud / non-technical losses: STEG loses about 19 % of production, 12 points technical and about 7 points illegal
  consumption (2026 press); 7,741 meter-fraud cases found in 2015, mostly Greater Tunis (WMC).
- Grid events: LV transformer and cable failures cluster in summer heat waves and the 21:00-midnight AC peak (2026
  press); STEG publishes continuity criteria in minutes per year (100-214 min), not per-feeder event counts.
- For 13 houses the natural rate is well under one event a week. The testbed keeps ONE scenario a week (8 scenarios, 8
  test weeks): a compressed but plausible schedule, stated as such on screen and in the docs.

## Decisions

1. **Testbed rate.** Every v4 fault that is not one of the eight scenarios is removed from the testbed (history and
   test spans) by replacing the affected rows with v4's own clean folder (`3_clean_data_without_anomalies`), same
   timestamps; the transformer rows too for events that touch it. Hard negatives (clouds, holidays: normal life) stay.
   The scenario picker gains a spacing rule so that no two scenario windows start less than 5 days apart, spreading
   them over the four blocks. The truth holds only the events still present. Clean windows v4 itself marks unclean
   (`unclean_windows.csv`) are reported, never hidden.
2. **Live operator screen** (`/steg/`), from the screenshots, all on real services:
   the agent at work (stages, possible causes supported / open / ruled out, the agent's step-by-step reasoning live,
   its weights after the last check, open the case); the stream heat map (houses x recent steps, coloured by the case
   family, model flags outlined); data entering the platform (feeder power step by step, per-house tiles with the
   reading and the detector's probability, the list of steps received); the transformer charts with the overload band
   and the 230 V +/- 10 % band shaded and the current value shown.
3. **Map.** Opens on Tunisia and flies by itself to the neighbourhood. At country level the 24 governorates are
   hoverable (approximate cells around each governorate seat, clipped to the outline: no boundary file is downloaded,
   and the screen says the boundaries are approximate). Only the region of feeder FDR-1 is live; every other region
   opens a card that says it is not connected. A search bar lets the operator pick the region / feeder to control.
4. Small fixes seen on the stream: suspected manipulation gets its own neutral chip (never "real grid event"); a house
   is coloured by its latest open case only; chart legends show the latest value instead of "n/a".

## Non-goals

No new model, no threshold change, no invented reading or score: a value the services do not hold is shown as missing
with its reason. The other regions are explicitly frontend-only.
