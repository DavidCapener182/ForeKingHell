# LM World Tour: recent form and equipment comparisons

The old Today badge labelled every composite score below the decisive cut-offs as “No clear change”. It hid improvements in individual measures and did not distinguish mixed results from limited evidence. The new Recent form card reads saved practice shots and presents direction and evidence separately. No records are changed. Existing charts, controls, review modes, Practice Planner, practice-day report, XP, personal records, and the Beginner → Tour benchmark ladder are independent, unchanged assessments.

## Sample selection

- Start from the selected Today date/session and club. Use the largest group sharing the same recorded context in that selection as the comparison anchor. Historical lookback is up to 300 raw attempts per club type within 180 days, most recent first. The actual club ID protects against comparing two clubs of the same type.
- Match available equipment and loft setting, provider, monitor settings/firmware, practice environment, shot intent, ball, normalization, session type and recorded conditions. Known disagreements exclude a shot from form. Missing context is disclosed and cannot support a “Well supported” verdict. Neither known values nor unknowns imply a controlled experiment.
- With at least four earlier compatible days on record, up to two can join the selected day if within 21 days; earlier eligible days then form the separate baseline (up to four). Otherwise the selected day is compared with up to four earlier eligible days. The same swing, date, or session cannot appear in both form cohorts. Deliberate setup comparisons can compare distinct swings from the same date, are limited to two known configurations, and do not infer causality.
- Both sides reject explicit invalid measurements, user exclusions, warmups/calibration, ineligible practice intents and verified duplicate swings. A genuine mishit is not a monitor error and stays in the all-attempt sample. Chart-only time, club, target and outlier controls do not redefine those cohorts. The audit distinguishes imported rows, plot counts, inspected and included comparison rows, exclusions and individual metric denominators.
- A questioned/misaligned direction is not used for straight rate or miss. Explicit estimates, reconstructed or invalid values do not support these stock-performance metrics. Older unflagged values can contribute descriptive evidence. Recorded mishit rate requires a strike label; unlabeled shots are not assumed good.

## Measurements and evidence

For each measure, calculate a practice-day result with at least five usable values. The comparison uses the median of those day results, weighting days equally; when no day qualifies, any pooled descriptive measure is marked observed only. Carry, speed and absolute miss use medians. A straight shot finishes within ±10 yd and, when its usable start direction is recorded, starts within ±3.5°. Rates are percentages, and differences between rates are percentage points. Carry variability is P80 minus P20. The companion distribution draws pooled P20, median and P80 from the same eligible attempts, so its median may differ from a day-weighted tile. Quantiles use linear interpolation. These are descriptive summaries, not confidence intervals.

Change bands start at 3 yd carry or spread, 2 yd absolute miss, 2 mph speeds and 8 pp rates. The band also allows for 65% of the larger observed between-day middle-60% spread, and, for non-rate measures, 15% of the larger pooled middle-60% spread. Within-band measures are reported individually. Direction uses comparable distance, accuracy, consistency and strike results: opposing material changes are Mixed; gains or losses alone give Improving or Declining. Speed remains an individual signal, not a proxy for skill. Stable requires at least two comparable dimensions and at least Provisional evidence.

- **Insufficient evidence:** no core measure has at least five usable readings on at least one day in each window. Available descriptive differences remain visible.
- **Early indication:** a core measure qualifies, but there are fewer than 12 eligible attempts on either side.
- **Provisional:** at least 12 eligible attempts on each side and a qualified core measure, but the repeatability and/or context checks are not met.
- **Well supported:** at least two core dimensions comparable, complete matching context with recorded alignment, and every decisive measure (or every qualified measure for stable) has at least 25 usable readings per side, data from at least three current and two earlier distinct days and sessions, and repeatability. Repeatability means all three current day results move in the direction by at least half the change band; for a stable measure its between-day variation must stay within its band. No statistical probability is implied.

The practice prompt uses the observed limiting measure and explains what to recheck after another import. History shows up to 12 real recorded session/context groups; gaps, setting labels and incomparable conditions are not inferred.

## Implementation and regression checks

- `src/lib/club-progress-comparison.ts`: shared cohort, comparison and recommendation rules.
- `src/lib/today-session-data.ts`: owner-scoped raw attempts and historical equipment context, opt-in on Today chart surfaces.
- `src/app/today/progress-visuals.tsx` and Today components: comparison panel, audit, distribution, history and club statuses alongside existing charts.
- `src/lib/club-progress-comparison.test.ts`, `src/app/today/progress-visuals.test.tsx`, and `tests/e2e/today-shot-chart-scale.spec.ts`: synthetic comparison and UI regressions. The before/after capture also uses labelled synthetic examples, not a private production shot record.
