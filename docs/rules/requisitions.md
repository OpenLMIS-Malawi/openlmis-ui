# Requisitions

See [Routing and data](routing-and-data.md) for query patterns and [Workspace and lists](workspace-and-lists.md) for requisition layout.

## Reference cache and readiness

- The [sign-in preload](../../src/routes/-requisition-preload.ts) uses foreground requests
  after checking requisition rights or supervision eligibility. Warm only user, roles, minimal
  facilities, programs and user programs, including on insecure origins. Leave node
  and group reads to their page or the gated download. Sibling reads continue after a
  failed lookup. Warm chunks on idle without running route loaders.
- Requisition pages and background access downloads share reference-data query options through
  `requisitionReferences`. Roles, minimal facilities, programs, user records/programs, nodes and
  groups stay fresh for the session; administrative saves still invalidate their keys. Foreground
  sign-in preloading fills the page cache, including on insecure origins. Keep exact grants and
  fresh upload authorization separate from cached picker references.
- Requisition lookups include requisition groups, processing periods, a program, currency settings
  and products and approved products by id and version.
- Download access refreshes read user/program assignments directly from the server, without device
  fallback. Requisition download references use an isolated fresh query cache so neither session
  freshness nor a pending page request can substitute an older grant generation. Keep background
  facilities/programs on separate query keys and reuse the fresh user from the current access generation.
  Keep background
  fail-fast handling, two transport slots, foreground priority and provider fairness.
- Node subset reuse prefers completed data; pages never await a background superset. Forced node
  authorization refreshes explicitly bypass covering caches.

## Editor performance and device status

- Batch routes render retrieved rows while membership verifies. Rows picked on the approval list
  or its recent matching cache verify list openings immediately. Opening membership reads only
  use background transport and govern offline capture for these openings; approveAll reports rows no longer approvable.
  Direct links verify before approval. Ignore opening results superseded by Sync, preserve record
  identity when availability is unchanged, and discard route cache on exit to preserve warm typing.
- Recent batch retrieveAll results stay fresh for 60 seconds; mutations invalidate them. Never
  remount the active grid through a background refresh on warm opening.
- Batch Sync uses the saveAll response and retains failed rows and reasons. Refresh membership
  afterwards without delaying success feedback. Remove confirmed approvals from every cached
  approval list before returning, then invalidate.
- For single Approve, refresh the baseline through GET after PUT, in parallel with
  Approve. Never adopt the PUT response ETag because it can carry the pre-save version.
- Approval editor rows/cards subscribe to their own draft line. Keep aggregate tab/grid work deferred
  so keystrokes do not synchronously rebuild unrelated rows.
- Grid widths use baseline formatted values and uppercase header fonts, independent of typing.
  Reserve ten quantity digits and let larger input text scroll internally. Virtual card spacers
  use list padding and item margins, never extra list items; expose item positions and total size.

- Batch grids virtualize against window scrolling, retaining focused rows and fixed colgroup widths.
  The header follows page scroll beneath the app header; Code/Name and totals pin horizontally.
  Total stays at the end of the table, reachable through page scroll, with single-pixel dividers.
- Group offline-copy status before draft status with `flex flex-wrap items-center justify-end gap-2`.
  Put this group above the grid, in the desktop product toolbar or below tabs for cards/Patients.
  Headers contain title, description and actions only. Hide unavailable device statuses on HTTP.
- Approve and Convert default to ten rows, matching legacy. Keep URL size choices intact.
- Reuse a collator and memoize facility sorting rather than constructing locale comparisons per row.
