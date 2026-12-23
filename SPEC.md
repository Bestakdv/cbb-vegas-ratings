# Data freshness and line sources

## Purpose

Let readers check when the displayed data was collected, how many games had usable lines, and which sportsbooks ESPN identified. Keep the game date distinct from collection time.

## Acceptance criteria

- Show the through date, team count and an Eastern time stamp in the dashboard header. Show the date of the timestamp even when it differs from the through date. Use daylight-aware formatting.
- Record collection completion in UTC immediately after the ESPN requests finish. Count provider names only from the first odds entry for each game with a usable spread and total. Group unnamed providers separately. Do not infer closing status.
- Show the share and counts of games with lines, plus provider counts in an accessible disclosure on the Teams tab. Use the published fit as the source of coverage. Do not fetch extra data on page load.
- For the existing dashboard only, use the verified data commit time labeled “Snapshot saved”. Never derive a fetch time from the page clock or a rebuild. Missing or invalid metadata must leave rankings usable and make unavailable details explicit.
- Preserve the eight-field raw fit, all model outputs, historical snapshots and the existing schedule. Store optional refresh details in the fit row so future snapshots retain them. Reject mismatched collection metadata.

## Verification loop

1. Exercise provider selection, missing names, coverage, timestamps across DST, stale metadata and legacy inputs with offline tests.
2. Run the pipeline and builder on simulated ESPN responses. Compare all ratings, fit statistics and projections with the original code.
3. In a real browser, check desktop and mobile layouts, keyboard expansion, the existing snapshot, fresh and legacy data, cached markup and dashboard navigation. Correct discrepancies and repeat before committing.

---

# Biggest Movers

## Purpose

Let readers identify the largest changes in Vegas-implied team strength and inspect those teams without losing their place in the rankings.

## Acceptance criteria

- Add a collapsed Biggest Movers disclosure between the summary cards and the rankings on the Teams tab. Show the comparison date and a preview of the leading gain and loss. Preserve vertical space on small screens.
- Show up to five national risers and five national fallers, independent of search, filters and sort order. Each entry shows national rank, team name, current AdjEM and signed change in points. Team buttons open the existing profile. Closing it restores focus and preserves table state.
- Reuse the published Momentum baseline, two-decimal Change values and inclusive 0.50-point threshold. Sort gains largest first and losses most negative first. Break ties by better current national rank. Exclude missing, nonfinite and stable changes. Preserve input order.
- Explain that this is a national comparison and show the date range. If one side has no qualifiers, explain why. If no comparable ratings exist, hide the disclosure and retain the existing unavailable message by the filters.
- Use native keyboard controls, visible text and signs independent of color. Keep the two groups side by side on desktop and stack them on mobile. No new requests, model changes, snapshot changes or scheduling changes.

## Verification loop

1. Add failing tests for both thresholds, ordering, tied cutoffs, invalid values, empty groups and immutability. Implement and rerun.
2. Independently reconstruct both lists using the dated snapshot and current ratings. Compare all displayed names, ranks, ratings and changes.
3. Test desktop and mobile in a real browser, including keyboard activation, profile return, filter persistence, old markup, unavailable history and one-sided movement. Check existing matchup and bracket navigation.
4. Fix discrepancies, repeat affected checks, then run both offline suites and inspect the final diff before committing.

---

# Matchup comparison

## Purpose

Give readers a side-by-side view of the two selected teams using the same published Division I ratings as the matchup predictor. Keep the predicted scores, spread, total and win probability unchanged.

## User experience

- Place the comparison below the prediction in the Matchup tab. Use the selected team names and records as column headings, in Team A and Team B order.
- Compare overall margin (AdjEM), offense (AdjO), defense (AdjD) and schedule strength (SOS). Show each value, national rank and a horizontal percentile bar. Explain the scale and that lower AdjD is better.
- Use a semantic table with row and column headings. Provide numeric text for the bars and preserve readability at 390px and desktop widths. Long names must wrap without pushing the page sideways.
- Team changes and bracket selections update both columns. Venue changes affect only the projection. Selecting the same team twice produces identical columns.

## Data contract

Use the current ratings feed and existing rank fields. For rank r among N teams, bar length is 100 × (N − r) / (N − 1), rounded to the nearest whole percent. First place maps to 100% and last to 0%. Published rank determines order even for tied displayed values. An unavailable value or invalid rank has no bar. A single-team cohort has no percentile.

Use national ranks regardless of table filters. No fetches, dependencies, model changes, workflow changes or historical data edits are required. Keep the comparison outside the prediction's live region. Version changed assets together and support the previous page markup.

## Verification loop

1. Write tests for rank boundaries, invalid inputs, defense direction and published rank mappings. Confirm they fail before implementation.
2. Implement the comparison and run both offline suites. Cross-check every team's four metrics against the published data.
3. In a real browser, check desktop and mobile widths, combined filters, long names, same-team selections, both home options, neutral projections, bracket navigation and cached markup. Compare the prediction output to the original page for the same inputs.
4. Fix any discrepancies and repeat affected checks. Commit only after the final build passes.
