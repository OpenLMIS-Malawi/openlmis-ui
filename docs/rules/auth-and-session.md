# Auth and session

## Rights and dashboards

**Render only what rights allow:**

- `permissionsOptions(userId)` (`src/features/auth/api/queries.ts`) loads permission strings
  once per session, parsed by `src/lib/permissions.ts` into names and `RIGHT|facility|program`
  grants. `RIGHTS` names the app's checks.
- For action flags read `.rights` from `ensureQueryData(permissionsOptions(...))` after
  checking opening rights. Prefetch only allowed data and pass plain flags to features.
  `rightsOptions` uses `select` for components. `fetchQuery` and `ensureQueryData` return
  the raw data. Follow the [feature boundary](routing-and-data.md#feature-based-modules).
- Facility/program pages check exact grants with `hasProgramGrant`. Unscoped rights or
  grants elsewhere never count.
- Create Orders deliberately offers requesting facilities with `ORDER_CREATE` for any program,
  matching the server's program-independent receiving-facility check. Order reads still need
  supplier facility-only grants or exact requesting-facility/program POD grants.
- User-changing saves call `invalidateUserQueries(queryClient, userId)`
  (`src/lib/user-queries.ts`). Per-user caches hold only the signed-in user's data; rights,
  Profile and Home refresh only when saving that user.
- Declare opening rights in the route's `staticData.rights` and await
  `requireRouteRights(queryClient, route)` before rendering. It reads the nearest declaration,
  including from a parent layout. A missing declaration fails closed. A user who lacks every listed
  right gets `ForbiddenError`.
- Shared guard helpers take `route`. Register new helpers in the
  [route rights check](../../src/integrations/route-rights.test.ts). Await or return
  the guard call, either directly or in a `Promise.all` array.
- Home and Profile are open after sign-in. Requisitions View and Offline Events declare rights
  for links and keep their custom access checks. Settings checks its feature flag before rights.
- The sidebar, palette, breadcrumb and account links and Home's Add User shortcut read opening
  rights from the router. Gate individual actions with the resolved rights set, including
  directly linked dialogs.
- Record-and-grant pages (Stock Card, stock events) use `useReloadForUser`
  (`src/hooks/use-reload-for-user.ts`) after identity changes.

**Access errors:** the default route error shows `NoAccessPage` for forbidden errors/server
`403`. Custom route errors use `ErrorFallback` with title/description and optional `back`
(replacing Back Home for list returns); it checks `isForbidden(error)` first. Refusable
`QueryBoundary` content shows `NoAccess`. Feature boundaries use `isRefused(error)`
(`src/lib/http.ts`) and a short in-place message, without importing auth.

**Unsaved work:** draft pages use `useDiscardGuard` (`src/hooks/use-discard-guard.ts`) for
router navigation. It registers `useLeaveGuard` for exits outside the router. Reloads, updates,
chunk Try Again and Back To Legacy call `whenLeaveAllowed` with `'leave'` for neutral wording;
sign-outs, including password changes, pass `'sign-out'` explicitly.
Both use `src/components/display/discard-changes-dialog.tsx`. During a save, `pending` holds link
clicks on dirty pages and external exits until the save leaves nothing unsaved. Back, Forward and
in-app navigation on device-draft pages are reset during the save. Device drafts pass
`flushBeforeLeave` to commit staged edits before navigation or an external exit. Only a failed
flush asks first. Every external exit, including reload, update, Back To Legacy and sign-out,
keeps the saved device draft.
`useBackToLegacy(hash)` appends an optional legacy hash path while keeping leave guards and
unload handling.
Browser reload and tab close use the native prompt. External identity changes follow
Authentication below.

**Charts:** use Recharts through `ChartContainer` and theme ramp `--chart-1`..`--chart-5`,
one hue light-to-dark, checked for even steps/contrast in both modes. Use the ramp in order
for ordered data. Status uses `success`, `warning`, `destructive` plus icon and label;
never color alone. `--offline`/`--offline-foreground` in globals.css define the lavender/purple
light/dark status pair; expose them through Tailwind and Alert variant="offline". This is a fixed
status palette, like info/warning/success, outside preset brand/chart tokens. Screen-specific
notice presentation belongs in [FM-165](../../plans/FM-165.md).

## Authentication

Login sends `POST /api/oauth/token?grant_type=password`. The service authenticates the client
first with `Basic base64(VITE_AUTH_SERVER_CLIENT_ID:VITE_AUTH_SERVER_CLIENT_SECRET)`, resolved
through runtime config. The persisted zustand store (`src/features/auth/store/login-data.ts`)
supplies bearer tokens to Axios and identity to router guards. `_protected.tsx` redirects
anonymous users to `/login?redirect=<page>`; login returns authenticated users through
`safeRedirect()` (`src/lib/redirect.ts`) or `/home`.

### Expiry and requests

- **A `401` keeps the page and drafts.** Axios marks the session `expired`, preserving user
  and refused token so legacy's old token cannot look new. Root `SessionExpiredDialog`
  asks the same user for a password when connected; offline editing remains available.
- Refused requests and new requests while expired await `waitForSession()`
  (`src/features/auth/lib/session.ts`), then replay once with the new token.
- Sign-out, another user signing in, or a refusal for an obsolete `sentFor` identity fails
  waits with `SessionEndedError`. Never resend as another user. A `401` for an already
  replaced token replays without treating it as a new expiry.
- Login/logout pass `session: false`, so their refusals do not open the dialog. Preserve
  explicit `Authorization`, including login's Basic header. Forgot/Reset Password use
  `anonymous: true`: no bearer and no session wait. Hide the dialog on `isSignInPage()` routes.
- Queries never retry `401`/`403`. Server expiry slides on calls: `expiresAt` from `expires_in`
  is only the earliest expiry, never a sign-out timer. Let `401` decide.
- Deliberate sign-outs call `useOfflineSignOut()` (`src/components/app-shell/offline-sign-out.tsx`).
  It owns `whenLeaveAllowed`, flushing edits before counting device work and asking once.
  Never wrap its callback in another leave check. Offline re-login needs the server; a
  failed renewal connection offers Continue Offline even when the browser claims online.

### Shared-origin sessions

`syncLegacySession()` runs on boot/storage events for `openlmis.ACCESS_TOKEN`,
`openlmis.USER_ID` and `openlmis.USERNAME`. `syncOtherTab()` handles our persisted store's
storage events across `/v2` tabs. A live session restores itself when legacy wipes the
origin's localStorage on a `401`.

- Track `sessionSource` (`own`/`legacy`). Only borrowed legacy sessions follow legacy changes.
  Direct logins remain independent.
- Missing legacy keys expire borrowed sessions, preserving drafts; legacy clears keys on
  both sign-out and refused tokens.
- Token changes without id changes are ambiguous because keys are written separately:
  retain the previous token and expire until identity changes or dialog login succeeds.
- Id changes always advance identity, even with the same token. If id arrives first,
  expire under it until its token arrives. Retain the token's original id in
  `legacyTokenUserId`; neither write order may release requests with mismatched credentials.
- Borrowed usernames follow late writes too, so reauthentication uses the latest username.
- Tokens are shared between UIs, so our logout also signs out legacy and calls
  `clearLegacySession()`. Leave preferences such as `openlmis.current_locale` untouched.
- Login is one-way: never publish our token or any `openlmis.*` keys. Legacy needs its own
  login; publishing the token leaves its rights-guarded routes inaccessible. See the
  [deployment guide](../deployment/deployment.md) for evidence and SSO requirements.
- Auth internals access the store, never direct localStorage reads. Features use the shared
  session accessors below.

### Identity isolation

- Features read identity through `src/lib/session-scope.ts`: `getSessionUserId`,
  `getSessionAccessToken`, `isSessionAuthenticated` and `subscribeSessionScope`. Import the
  `SessionEndedError` re-export there too; never import auth from another feature.
- `src/integrations/tanstack-query.ts` clears all queries when the user changes, including
  sign-out, another login and legacy identity changes. Keys need no user id except actual
  per-user data such as rights.
- `_protected.tsx` hides/remounts routed content on identity changes, awaiting
  `router.invalidate()` to rerun loaders/rights/facility-program checks. External changes
  drop drafts without prompting. Deliberate navigation/sign-out uses discard guards;
  expiry and same-user renewal preserve drafts and loader data.
- Routed writes, including dialogs, use `useSessionMutation` (`src/hooks/use-session-mutation.ts`).
  It captures mounting identity, checks before/after work, suppresses stale callbacks and
  checks again when callbacks settle. After **every await**, including caught refetch failures,
  async completions call `isCurrent()` before fallback cache writes, form resets or callbacks.
  Features import this shared hook, never auth. Auth operations use ordinary `useMutation`.
- HTTP captures identity at request creation and checks before sending, after session waits
  and on responses. Reject obsolete `sentFor` before sending; stale successful reads must
  not continue multi-step saves as another user.
- Multi-request operations capture `getSessionScope()` and check before each request/batch.
  `settleFew` checks before/after each task and rejects on `SessionEndedError` or scope changes,
  clearing its queue. Ordinary item failures allow remaining tasks to finish.
- Error-path rollbacks also capture scope and call `assertSessionScope()` before cleanup.
  Already-sent writes may finish server-side with the original token; their results must
  never update the next user's page.
