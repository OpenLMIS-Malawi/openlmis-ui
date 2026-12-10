# Offline persistence and recovery

See [Testing and browser work](testing-and-browser.md) for offline fixtures.

## Offline

- Batch approval stores owner-scoped sessionStorage approval markers on insecure origins: ids and attempt metadata only, never quantities.

See [FM-165](../../plans/FM-165.md) for scope, UI decisions, timing and rollout limits.
Keep business data in Dexie, server cache in Query and app assets in the service worker.

### Module ownership and providers

- `src/lib/` owns generic providers, coordinator, locks, access, connectivity, session scoping,
  draft storage and the serial writer. Features own datasets, endpoint readers and policies;
  routes compose features and register services. Preserve the feature import boundary.
- Providers declare a unique id, translated label, table, scopes, fetch, freshness, acceptance
  checks and `refreshOn` triggers (`sign-in`, `periodic`, `force`, `accepted`) through
  `defineDownloadProvider`. Sign-in has its own top-priority trigger. Scopes carry a complete
  key, display id/name and optional facility/program refresh key. Empty scopes are valid; reject
  mismatched records.
- Keep offline route capability in shared shell policy, separate from dataset eligibility and
  downloaded readiness. Do not put route declarations or a second eligibility policy on providers.
- Only the coordinator publishes complete owner-scoped access/dataset generations under the
  download Web Lock. Foreground reads never persist partial generations. Recheck shared schedule
  deadlines under that lock; keep upload locks separate and retain complete older bundles.
- Upload access reads bypass the download lock without publishing, reusing current-epoch access.
- Pause new background reads during route loading and for 1.8 seconds after navigation settles.
  Start home-stock datasets after lighter dataset workers finish; keep complete generations and
  visible failures. Foreground requests bypass this gate.
- All background dataset, access and time-zone HTTP reads share a two-request transport limit,
  admitting queued reads from the provider with the fewest held slots and rotating among ties.
  Reads stay FIFO within each provider; freed slots drain after failed tasks can abort siblings.
  Downloads wait while foreground HTTP requests are active; foreground work never waits on the
  download gate. Upload access checks remain foreground work with ordinary request timeouts.
- Only background downloads use a 20-second timeout (60 seconds for home stock and the receive
  catalog, whose server reads can exceed 20) without immediate timeout retries. Run tasks
  serially within each dataset. After a timeout, 5xx or non-JSON gateway response, skip its remaining
  tasks for this run, abort sibling reads, retain complete older bundles and record every skipped
  scope for visible retry with the existing schedule backoff. Other datasets continue.
- Foreground bundle reads retain ordinary renewal behavior; only background downloads fail fast.
  Accepted events request scoped refreshes. Preserve trigger priority and visible retry feedback.
- Keep business payloads, access snapshots, drafts and queues out of localStorage. The deployment
  time zone, deployment date format and per-database download schedule are intentional localStorage
  metadata.

### Data, session and identity

- Download access refreshes read user/program assignments directly from the server, without device
  fallback. Requisition download references use an isolated fresh query cache so neither session
  freshness nor a pending page request can substitute an older grant generation. Keep background
  facilities/programs on separate query keys and reuse the fresh user from the current access generation.
  Keep background
  fail-fast handling, two transport slots, foreground priority and provider fairness.
- Node subset reuse prefers completed data; pages never await a background superset. Forced node
  authorization refreshes explicitly bypass covering caches.
- `getLocalDb()` opens one database per deployment/user. Close on identity change without
  deleting records. Use `LOCAL_TABLES` and `localTable`; use `local-records.ts` for owned records.
  Add one new schema version per PR, never reuse a number, and rebase before merge. Preserve
  released data during upgrades.
- Physical Inventory references are draft-owned snapshots captured on online open, outside
  dataset generations. Commit them with the copy under its revision and matching generation.
- Capture owner/session scope before async work; check after awaits and inside write transactions.
  Late upload outcomes may persist only for their original owner, never update another user's UI.
- Access snapshots whitelist fields and preserve raw permission strings, never credentials.
  Refresh grants after reconnect/renewal. Local access availability never authorizes an upload.
- Use `deviceQuery` with explicit connection state for server-or-device queries; use
  `onlineOrDevice` within dataset readers for unreachable reads, timeouts or non-JSON gateway
  failures. Definitive service errors and cancellations never fall back. Missing local data raises
  `LocalDataUnavailableError`, never a server 404. Preserve device markers and freshness bounds.
  Use `withOfflineAccess` when a read must select the saved access snapshot offline.
  Exception: Issue counterparties (`counterpartyOptions`) and `eventValidReasonsOptions` wrap
  `onlineOrDevice` in the server query key with `offlineAccessQuery` freshness, so admin saves
  still invalidate those entries.
- Device data shows `SnapshotAlert` with its download time unless a refetch is in flight:
  You're offline when offline, Can't reach the server when the app counts as online.
  Its times omit seconds. Pending-work notices pass `OfflineAlert` a `short` text shown below
  `@2xl/main`.
- Use `homeStockScopes`/`isHomeStockScope` for home-stock eligibility and `homeStockPrograms`
  with event grants for event pickers. `useDownloadedScopes` applies caller acceptance offline.
  A kind's `download` lists datasets with acceptance: home stock takes a minimum format through
  `HOME_STOCK_ACCEPTANCE` (Adjustments 4+, Stock On Hand 5+, Issue and Receive 6). Receive also
  needs `receive-catalog`: refresh at sign-in, including expired-session sign-in; reuse complete
  catalogs across reloads regardless of age. Refresh preserves typed and scanned new lots.
  Pickers derive readiness with `programReadiness` from `readScopeState` states
  (ready, ineligible, missing, outdated).
  Offline, rows stay disabled without a reason while the device is read. Then enable rows
  that can open; unavailable rows show Not Downloaded with a visible reason.
  Keep downloaded balances separate from queued events. Stock On Hand reads downloaded home
  stock; Stock Card keeps viewed home histories per owner until replaced by a newer view. Check home
  scope and exact grants separately from route capability; show local absence, never a 404.
- Offline scans consult complete saved mappings. Absence means unavailable locally, never proof
  that a barcode is globally unregistered. Preserve exact product versions and typed values.
- Flush drafts before guarded transitions and Log Out. Count owner-scoped work once, deduplicate
  ids and exclude resolved work. Warn neutrally if counting fails; retain committed work.
  Scope confirmations to identity. Expiry pauses sync without blocking local editing.

### Drafts, queue and recovery

- Requisition device drafts retain their server modified date and ETag; Sync rebases concurrent
  edits through a three-way field merge. Persist changed-field base values in the v17
  draft shape; only fields changed differently on both sides need a choice. Ambiguous PUTs
  reconcile through GET before another write; requisition writes have no client timeout.
  Close never discards edits; Update remains explicit and confirmed. Store baseline comment/date
  values for unsynced draft counting; register feature counters through route composition.
- Enable downloads/drafts through kind policy. Use the shared revisioned draft store and serial
  writer; inventory supplies revision-aware write/clear callbacks. Stage immediately for leave
  protection; announce a save only after commit. Failed saves remain visible during retries.
- Enforce one editing draft per kind/facility/program. Compare id/revision on durable transitions;
  conflicts require explicit Load/Copy. Subscriptions never replace edits. Archive atomically.
- Flush, validate and sign before atomically freezing the draft and one immutable queue row.
  Preserve the exact body/localEventId; repeated confirmation reuses it. Frozen drafts cannot
  autosave or be discarded. The editor never sends an offline POST directly.
- Foreground delivery holds event ownership while waiting and releases it on every enqueue
  failure. Poll remote ownership only for queued/sending work; teardown listeners and timers.
  Exclude active access preparation from the 1.5-second foreground start deadline.
- Serialize uploads with an owner-database Web Lock. No timeout lease fallback. Require fresh
  session/connection-scoped access and exact grants; absent grants pause rather than refuse.
- Commit attempt metadata before dispatch. Send oldest eligible work once; sending/uncertain
  work blocks later events in its facility/program. Recover orphaned sends only under the lock.
- Queue transport never waits for renewal, interceptor-replays a 401 or retries mutations.
  Proven not-sent failures restore the owner's queue. Recognized service 401 pauses for renewal.
- Verified acceptance atomically saves a receipt and removes the queue row. Receipt-write errors
  retry local persistence under the lock, never the POST. Unknown outcomes never auto-resend.
- Refused Retry explicitly requeues the same frozen body without confirmation; retain attempts and
  require uploader checks. Keep Copy For Correction secondary; uncertain work never gets Retry.
- Recovery checks owner/revision/status/attempt transactionally. It Was Recorded writes a user
  receipt; Send Again needs a duplicate warning and scoped grant. Preserve payload/history.
- Only never-attempted queued work is removable as unsent. Keep changed linked drafts. Refusal
  correction retains the original and archives edits; dismissal retains audit history. Accepted
  removal keeps minimal duplicate protection. Never delete sending/uncertain work as unsent.
- Keep recovery available for owned work without offline-kind rights. Protected history links
  still require viewing rights; never preload them. Never expose raw transport JSON/revisions.
  Prune only accepted records, never unresolved work or archived copies.

### Connectivity and shell

- Use `src/lib/online.ts`, never navigator.onLine elsewhere. No-response failures establish
  disconnection; cancellation, local absence and timeouts do not. Browser hints request probes.
  Never overlap probes; retain backoff until a real API request succeeds.
- Queries use networkMode always. Pass errors to shared page/list/dialog/widget fallbacks using
  `useOfflineFailure`; reconnect retries must use the same path. Custom route retries invalidate
  failed loaders before reset; offline failures wait for connection. Report caught errors through
  the shared reporter.
- Only offline failures (`isOfflineError`, offline chunk failures) show Not Available Offline;
  other errors show the normal error page, whose Try Again reruns the route even offline.
  Try Again on a chunk failure reloads through the leave guard when `canReloadIntoWorker()`.
  A rerun that fails again focuses the error heading.
- Route capabilities gate direct routes/preloads as well as navigation. Use the shared offline
  navigation dialog provider across sidebar, account menu and palette, preserving context and focus.
  Check server-action guards before work and after async access reads. Keep keyboard activation and descriptions.
- Offline Events opens for every signed-in user offline, even without downloaded access.
  As legacy, its Details column shows each line's product, lot, destination, source or reason
  and quantity: an item-count button opens a scrolling `PopoverContent width="table"` with
  `DeviceEventLines` (table, or cards below 672px) in a `ScrollArea`. Types reuse
  `transaction-history.type-*` labels; Unpack keeps its own.
  Event Details puts status notices above the lines. In its `useDialogCardLayout` cards layout the
  footer shows Retry, Copy For Correction or Transaction History, then Close; other actions go in
  "...", except a lone Remove or Dismiss, which stays a trash icon button.
- Requisition lists and saved single/batch routes open offline using complete owner-scoped copies, separate from delta drafts. Keep single and batch readiness distinct; server actions still require a connection.
- Hidden pages retain drafts/guards only for a valid protected match in the same session scope.
  Persistent overlay drafts stay mounted behind the visibility gate; transient overlays close.
  Discard decisions opt out so navigation and Log Out remain answerable.
- Use one persistent shell StatusAnnouncer; visual notices are notes, never extra live regions.
  Suppress redundant connection failures while offline. Completion requires verified work;
  silent refresh/no-op passes must not replace visible progress or reset completion countdowns.
- Start offline services dynamically after sign-in; stop subscriptions/timers on teardown.
  Wire feature services directly in route composition rather than through callback globals.
  Keep routed content mounted; lazy services publish memoized work/status through sibling Suspense.

### Service worker

- Register once in production through `src/lib/service-worker.ts`, never on component mount or
  through virtual:pwa-register hooks. Derive scope and assets/catalogs from BASE_URL.
- Precache app assets; runtime-cache only configuration/catalogs, network-first. Never cache
  API data in the worker. Use openlmis-ui-prefixed caches to coexist with legacy.
- Apply updates only to the requesting tab through the leave guard. Call allowUnload just before
  reload; retain protection if reload never happens. Verify using a production build.
- Chunk-load recovery reloads once online through the guard. Offline route/chunk failures show
  Not Available Offline and retry on reconnect, without reload loops.
- Chrome can abort a boot module the worker served, leaving a blank page. The `index.html` listener
  reloads once when a module script fails, at most every 10 seconds; keep it.

### Add an offline screen

- Declare event right, `download` datasets with acceptance, drafts, routes and label in
  EVENT_KINDS; register read-only
  routes in shared shell capability policy. Check readiness with `useDownloadedScopes` separately.
- Keep endpoint readers, snapshots, scope/freshness checks and upload policy in the owning
  feature. Register its download provider through route composition with complete typed scopes;
  use `RIGHTS`, owned-record helpers, `DeviceSnapshot`, `usePrintReport`,
  `useReloadOnConnectivityChange` and `ListError`.
- Reuse coordinator, session checks, draft store/writer, queue and locks. Stock editors use
  useDeviceSubmission/useDeviceDrafts; other editors supply revision-aware persistence callbacks.
- Add schema versions for persisted changes. Preserve typed fields, display lookups and exact
  payloads. Test absent data, owner changes, conflicts, grants and interrupted delivery at the
  cheapest useful boundary. Translate copy in every locale and verify Arabic layout.
