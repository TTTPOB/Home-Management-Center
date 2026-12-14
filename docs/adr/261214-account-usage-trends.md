# Account usage analysis in the usage workspace

- Status: Accepted
- Date: 2026-12-14
- Decision makers: Human (upstream account attribution, searchable active entities, visual simplicity), Agent (navigation and interaction design)

## Context

Operators need to compare subscriptions, then identify which people, keys and models consumed each subscription. A dense dashboard with all breakdowns visible makes the active scope difficult to read.

## Decision and rationale

Use an independent Accounts tab. Render one coordinated line and donut pair with a shared selectable legend. Start with upstream accounts, drill into people and models, and allow switching to client keys at any time. Use Home attribution rather than maintaining a second editable people directory. Derive each picker from positive request counts in the selected window under the other active filters. Leave missing attribution visible. Changing the metric or cumulative mode does not change the scope or the donut denominator.

Place calendar precision, time zone and optional reset references behind the time controls. A reference selects dates only. Reconstruct earlier cycles as estimates and never trigger quota collection. Request server aggregates only while this tab is mounted; use local regrouping for interactive filters. An older server without the declared capability shows an explicit unsupported state.

## Alternatives and reconsideration

Do not add a permanent chart stack to the overview or fetch raw usage pages. Avoid a parallel local identity map and timeline polling. Reconsider simultaneous views if users need side-by-side comparisons, or server-side filtering if typical windows no longer fit the aggregate query limits.
