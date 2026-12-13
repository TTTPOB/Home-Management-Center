# Provider quota follows credential identity

- Status: Accepted
- Date: 2026-12-13
- Decision maker: Agent (panel)

## Context

A provider configuration row may represent several credentials. A quota observation belongs to one credential, and its last reported balance can remain exhausted after an operator clears a scheduling block.

## Decision

Resolve native keys individually and expand compatibility groups into their member keys. Match the canonical key ID exactly against the upstream workbench's snapshot data. For a keyless compatibility group use its credential selector. A missing ID or missing snapshot does not authorize a write.

Use the workbench's foreground read interval and fetch detail for missing rows on a truncated page or incomplete sets of windows. Render only the windows returned, alongside their observation time and collection state. Show a scheduling pause only when Home reports an active quota block. Put per-key recollection and cooldown clearing in the provider detail sheet, including on compact screens.

## Rationale and alternatives

Joining by provider name, group ID or the first key would misattribute usage and could target a sibling credential. Repeated active probes from the browser would duplicate Home's scheduling work. Inferring a pause from a zero balance would misrepresent historical observations and manual recovery. The existing management operations can refresh a snapshot or clear a block independently; neither requires a reset credit.

## Reconsider when

Revisit the join if Home changes key identity semantics. If many keys routinely fall outside the first snapshot page, evaluate batched filtered reads instead of per-key detail fallback.
