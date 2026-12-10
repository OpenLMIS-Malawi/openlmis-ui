# AGENTS.md

Working reference for contributors and agents writing OpenLMIS UI code. The React frontend
runs beside the legacy AngularJS UI under a URL prefix.

- Read the applicable contributor guides below before changing code or workflow.
- Use [README.md](README.md) for setup, scripts, environment variables and project layout.
- Use the [docs index](docs/README.md) for user, support and deployment material.
- Keep one plan per Jira ticket in `plans/<KEY>.md`. Include a team summary, mapped API
  calls and UI/UX decisions. Write it with `plan-implementation` before coding, commit it
  with the PR and update it in that PR when implementation departs from it.

## Guide map

Read every row that applies. Route-family entries add to the general routing and access rules.

| When you touch | Read |
| --- | --- |
| `src/routes/`, `src/integrations/`, `src/lib/key-factory.ts`, feature API or query options | [Routing and data](docs/rules/routing-and-data.md) |
| Any protected route loader, navigation rights, sign-in or logout, `src/features/auth/` | [Auth and session](docs/rules/auth-and-session.md), [Routing and data](docs/rules/routing-and-data.md) |
| Workspace, dashboard or list route, app shell layout, table pagination, print or selection | [Workspace and lists](docs/rules/workspace-and-lists.md), [Routing and data](docs/rules/routing-and-data.md) |
| `src/components/form/`, `src/components/form-dialog/`, modal, inline edit or date controls | [Forms and dialogs](docs/rules/forms-and-dialogs.md), [Generated UI and registry components](docs/rules/ui-and-registry.md) |
| `src/components/ui/`, `src/components/data-table/`, `components.json`, any shadcn regeneration | [Generated UI and registry components](docs/rules/ui-and-registry.md), [Internationalization and RTL](docs/rules/i18n-and-rtl.md), [UI skill references](docs/rules/ui-skills.md) |
| `public/locales/`, i18next, language changes, directional layout, portal placement or mixed-direction text | [Internationalization and RTL](docs/rules/i18n-and-rtl.md) |
| `src/features/reference-data/`, shared lookups, facility/program picker, administration lookup routes | [Reference data](docs/rules/reference-data.md), [Routing and data](docs/rules/routing-and-data.md) |
| Offline Events, saved lists, device drafts, queue, downloads, IndexedDB, local ownership or service worker | [Offline persistence and recovery](docs/rules/offline.md), [Auth and session](docs/rules/auth-and-session.md) |
| Stock event editor, stock event or stock management routes, barcode or lot handling | [Stock events](docs/rules/stock-events.md), [Routing and data](docs/rules/routing-and-data.md), [Workspace and lists](docs/rules/workspace-and-lists.md), [Offline persistence and recovery](docs/rules/offline.md) |
| Requisition, approval, Convert To Order or requisition administration routes and `src/features/requisitions/` | [Requisitions](docs/rules/requisitions.md), [Routing and data](docs/rules/routing-and-data.md), [Reference data](docs/rules/reference-data.md), [Offline persistence and recovery](docs/rules/offline.md) |
| `docker/`, `Dockerfile`, runtime config, gateway paths, locale settings, app configuration or deployment flags | [Configuration and deployment](docs/rules/configuration-and-deployment.md) |
| Module ownership, composition or a shared dependency change | [Structure audit](.agents/skills/structure-audit/SKILL.md), [Routing and data](docs/rules/routing-and-data.md) |
| Vitest fixtures, Playwright, test backend, browser verification or legacy comparison | [Testing and browser work](docs/rules/testing-and-browser.md) |

## Commands

Use pnpm. The [README scripts](README.md#scripts) list the full set.

```bash
pnpm dev              # Vite dev server
pnpm build            # Type-check + production build (tsc -b && vite build)
pnpm check            # Biome lint, format and organize imports
pnpm lint:ds          # shadcn/lint via Oxlint
pnpm test:run         # Vitest single run
pnpm vitest run src/hooks/use-mobile.test.ts   # Single file
pnpm sort-messages    # Sort translation keys
```

Lefthook runs staged Biome fixes, translation sorting and `tsc --noEmit` before commits;
Biome, design-system lint, typecheck and the full test suite before pushes.

Several agents share a machine. While iterating, run the focused files the change touches.
Leave the full suite to pre-push unless asked. Keep the local `maxWorkers` cap in
`vite.config.ts`. CI uses Vitest's default workers across two shards. Follow any shared
lock protocol recorded for the work before running a full suite or Docker Verify.

## Application invariants

### Routing, ownership and data

- TanStack Router owns the file-based routes and generates `src/route-tree.gen.ts`.
  Edit the source route. Parenthesized groups add no URL segment.
- Features import no sibling features except Reference Data, which has no outbound feature
  dependencies. Routes compose features and pass data as props.
- API modules use the shared Axios integration. Query options live beside feature API
  modules and use the shared factory in `src/lib/key-factory.ts`. Preserve the online and
  device key namespaces and cancellation behavior when changing a query.
- Default to nonblocking `prefetchQuery` with a `QueryBoundary` around the smallest
  data-dependent subtree. Block for permission or when the route must have a result before
  it can render. Use `pendingComponent` for a blocking loader. Never await `prefetchQuery`.
- Use the backend contracts on master and preserve legacy permissions, validation and
  request behavior where the plan gives no authorized change. Keep request order,
  preloads and lazy module boundaries in mind when moving code.
- Check opening rights before rendering a protected page. Register shared guards in the
  [route rights check](src/integrations/route-rights.test.ts) and follow the
  [loader access rules](docs/rules/auth-and-session.md#rights-and-dashboards).
- Identity changes must abort or ignore old-owner async work. Re-check the active user
  when consuming an awaited authorization or read. Keep leave guards and fresh upload
  grants. Never expose cached state to a different owner. Use the
  [session isolation rules](docs/rules/auth-and-session.md#identity-isolation) and the
  [offline screen checklist](docs/rules/offline.md#add-an-offline-screen) together.

### UI, locale and deployment

- Use the workspace parts, content width and URL search conventions in
  [Workspace and lists](docs/rules/workspace-and-lists.md). Keep translated skeletons, error
  states, focus, pending transitions and table/card controls consistent with the ready view.
- Use typed shadcn variants and plain layout wrappers. Never add a consumer `className`
  to a shadcn primitive. All six design-system rules stay at error. Preserve each shipped
  behavior in the [primitive customization table](docs/rules/ui-and-registry.md#design-system-linting-shadcnlint)
  when regenerating. Check form, form-dialog and data-table registry boundaries before
  importing new helpers.
- Every screen works in both directions. Use logical utilities and honor the physical-side
  exceptions for placement, Sidebar and Sheet. Pass raw interpolation values to i18next.
  Read [the RTL alignment rules](docs/rules/i18n-and-rtl.md#right-to-left-support-rtl) before
  checking icons, portals or layout. Keep catalog keys flat, sorted and translated.
- The deployment prefix comes from `import.meta.env.BASE_URL`. Derive app URLs and public
  asset links from it. Keep the shared API root-absolute at `/api`, preserve runtime config
  and follow the [base-path guide](docs/rules/configuration-and-deployment.md#deployment-and-the-base-path).
- Some environments use HTTP. Use `randomId()` for ids and the app online helpers for
  connectivity. Keep secure-context checks on device features and support direct posting on
  HTTP. Never bypass these helpers with raw browser API calls.
- Translate user-facing errors at the UI boundary with approved helpers. Keep status
  identifiable by text and icon, including under Arabic layout. Avoid extra API requests
  and preserve scroll, focus and navigational state across read retries.

### Offline and delivery

- Keep business data in Dexie, server cache in Query and assets in the service worker.
  Snapshots, drafts and queue records are owner-scoped. Use app scope, session, persistence
  and lock helpers and keep readiness distinct from connectivity.
- Keep exact payloads, revisions, metadata and scope through retry or recovery. Never
  replay an uncertain write as a fresh submission. See
  [Drafts, queue and recovery](docs/rules/offline.md#drafts-queue-and-recovery).
- Preserve saved drafts on leave, reload, sign-out and Back To Legacy. Active saves and a
  failed final draft flush still need their documented leave handling. Record the approved
  write behavior and recovery path before changing an offline workflow.
- Browser fixture traffic must fail closed for stock POSTs and failed API stubs. Temporary
  profiles go under the system temp directory and are removed after the scenario. Read
  [Browser tests](docs/rules/testing-and-browser.md#browser-tests) before running them.

## Code Conventions

- **pnpm only**; never npm.
- **Kebab-case filenames**, enforced by Biome. Routes retain TanStack's `$param` and `users_`
  (no nesting) syntax.
- **`type` over `interface`**, enforced by Biome.
- **`@/*` imports**, mapping to `src/*`.
- **Logical CSS only**, subject to the physical-side exceptions in RTL above.
- **Colocated tests**, such as `use-mobile.test.ts` beside `use-mobile.ts`.
- **Tests earn their place**: protect a meaningful, plausible regression in our code that
  existing tests or static checks do not adequately cover. Choose the cheapest useful
  boundary: pure logic for domain rules, focused interactions for workflows. No test per
  component/function, routine label/default snapshots, mock-return echoes or tests of stock
  shadcn, Base UI, React or other packages. Trust dependencies; test our decisions and
  integration. Use [test-audit](.agents/skills/test-audit/SKILL.md) for suite audits or disputed
  test value.
- **Tests first when warranted**: write a meaningful failing test before implementation.
  Start bug fixes with a reproducer; reuse adequate coverage instead of adding duplicates.
- **One suite timeout**: `vite.config.ts` sets test timeouts; `src/test-utils/setup.ts` sets
  `findBy*`/`waitFor` waits for loaded machines. Never pass per-test/query timeouts. Use
  Testing Library's `waitFor`, not `vi.waitFor` (its own 1 s timeout). Cache-seeded
  `useSuspenseQuery` tests set `staleTime: Infinity` to prevent mount refetches.
- **Biome format**: 2 spaces, single quotes, trailing commas, 100-character lines.
- **No Co-Authored-By lines** in commits or PRs.
- **No em dashes** in code, comments, UI copy, translations, docs, commits or PRs.
  Use a plain hyphen or rephrase.
- **Human docs**: Write user, support and deployment guidance in `docs/<topic>/` and index
  it in `docs/README.md`. Use plain language and include internals only when readers need
  them. Use Markdown as the source, never a PDF. Put contributor and agent rules in
  `docs/rules/` and link to them from this guide map.
- **Necessary comments only**: maximum one line, no ticket/issue attributions. Prefer clear
  naming.

## Pull Request Format

Keep descriptions short:

1. Ticket link at the top, on its own line.
2. `## Changes` with concise, one-line bullets only. No paragraphs or process narration.

No Screenshots section. Omit inapplicable sections; never write "N/A".

```markdown
https://tracker.example.com/BROWSE/ABC-123

## Changes

- Add `surface` to `Card` so consumers stop overriding `bg-card`
- Replace arbitrary text sizes with the `text-2xs` token
```

## Skills

Follow the [project UI skill references](docs/rules/ui-skills.md) for existing components,
new screens, performance and skill maintenance.

Skills live in `.agents/` and `.claude/`; `skills-lock.json` pins external skills.
Read the applicable skill before using it.

| Skill | Use for |
|---|---|
| `plan-implementation` | Research legacy/ticket and write `plans/<KEY>.md` before code |
| `review-pr` | Review correctness, simplification, conventions, React/shadcn and legacy parity in parallel when warranted and authorized. Give Structure and Tests verdicts and fix verified findings within scope |
| `structure-audit` | Review ownership, dependencies and composition in a diff or an area |
| `ticket-review` | Verify shipped criteria. Comment and mark Done only when explicitly requested. Never close Epics |
| `new-ui-rollout` | Add, update or remove the UI on a server without downtime and prepare deployment PRs |
| `sync-translations` | Sync all catalogs after `en.json` changes |
| `test-audit` | Audit test value, redundancy and feedback cost |
| `shadcn` | Add, debug, style and compose shadcn components |
| `frontend-design` | Design and build new UI |
| `vercel-composition-patterns` | Compound components, render props and providers |
| `vercel-react-best-practices` | React performance review/refactors |
| `skill-creator` | Create or improve skills |
