# Focus small series without changing their share

Accepted · 2026-12-14 · Decision maker: Agent (stacked view requested by the user)

## Context

An account can contribute less than a pixel to the stacked trend. The legend already supports drill-down, which changes the analysis scope.

## Decision and rationale

Default to stacked areas and retain independent lines. Give each named legend entry a separate zoom button that rescales only the trend. Keep the distribution, denominator and filters unchanged. Clicking the label still drills down. Use significant digits for small axis ticks.

## Alternatives and reconsideration

Minimum band heights distort totals. Hover-only selection excludes touch users. Revisit small multiples if operators need simultaneous comparisons of several tiny series.