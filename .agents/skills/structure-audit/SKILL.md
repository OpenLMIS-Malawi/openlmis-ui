---
name: structure-audit
description: Review OpenLMIS UI module ownership, dependency direction and composition in a pinned diff or a named area. Use for structure reviews, module boundary changes, simplification audits and identifying small safe seams in large or frequently changed modules.
---

# Structure audit

Start at the [guide map](../../../AGENTS.md#guide-map) and the [feature boundary](../../../docs/rules/routing-and-data.md#feature-based-modules).
Read the applicable [modularity](references/modularity.md) and
[composition](references/composition.md) lenses.

## Diff mode

Pin the reviewed SHA and base. List changed imports, exports and composition points.
Trace each meaningful edge to its owner and callers, including dynamic imports, registry
consumers and route entries. Check the concrete consequence of crossing ownership,
sharing state or pulling work earlier. Keep types, runtime behavior and generated edges
distinct. Check for an existing helper in the right owner before proposing a new seam.

## Area mode

Name the area, entry points, upstream dependencies and downstream consumers. Inventory
responsibilities and contracts by file. Use file size and churn over a named range as
context. Rank proposed small seams by consequence, evidence and cost to verify. Leave
intentional colocations intact when splitting would scatter one lifecycle.

## Result

Give a **Structure verdict** with the pinned SHA, review scope and file/line evidence.
Each finding identifies the edge, owner, consumer, concrete consequence and smallest
viable change. State relevant preserved contracts, such as query identity, order and
cancellation, route access, draft ownership, mount lifetime, focus and lazy loading.
Call out uncertainty explicitly. Make changes only when authorized.
