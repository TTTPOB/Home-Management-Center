# Publish HMC independently of the Home binary

Status: Accepted · Date: 2026-12-14 · Decision maker: Human (independent releases), Agent (deployment method)

## Context

Updating the embedded dashboard alone would require replacing and restarting the production Home scheduler.

## Decision and rationale

Publish the same multi-entry HMC build separately. Home serves it from MANAGEMENT_STATIC_PATH on the existing origin. Publish hashed assets before HTML and retain previous chunks for open tabs. Use the build manifest to identify and verify the deployed revision. Roll back by publishing a compatible previous build. No change to the embedded distribution or its CI pin is required.

## Alternatives and reconsideration

A separate HTTP service or origin adds routing and access-policy work without improving the release boundary here. Reconsider if Home stops reading assets per request, if the serving policy changes, or if independent hosting becomes necessary.