# AGENTS.md

Working reference for humans and agents writing OpenLMIS UI code. The React frontend runs
beside the legacy AngularJS UI under a URL prefix.

Keep each document focused on its audience:

- **AGENTS.md**: coding conventions, patterns and constraints.
- **README.md**: setup, environment variables, scripts and project layout.
- **[docs/](docs/README.md)**: guidance for users, support and deployment. Use plain language;
  include internals only when readers need them. Keep coding guidance here.
- **plans/**: one `plans/<KEY>.md` per Jira ticket, written with `plan-implementation` before
  code and committed with the PR. Include a team summary, mapped API calls and UI/UX decisions.
  Update the plan in the same PR whenever implementation departs from it.

## Commands

See [README.md](README.md#scripts) for all scripts. Use pnpm only.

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

Several agents often share one machine. While iterating, run only the test files your change
touches; leave the full suite to the pre-push hook unless asked. Keep the local `maxWorkers`
cap in `vite.config.ts`; CI uses Vitest's default workers across two test shards.

## Architecture

**Stack**: React 19, TypeScript 7, Vite 8 (Rolldown), Tailwind CSS v4, shadcn/ui,
TanStack Router + Query, TanStack Form + Zod, Axios, i18next.

### File-based routing (TanStack Router)

Routes live in `src/routes/`. Never edit generated `src/route-tree.gen.ts`.
Parenthesized groups such as `(protected)` add no URL segment; underscore-prefixed routes
such as `_protected.tsx` provide layouts.

### App shell

The protected layout has an icon-collapsible sidebar (`Ctrl/Cmd+B`) and top bar, adapted
from `@7ovr/app-shell-1`. `NAV_GROUPS` in `src/lib/config.ts` drives both the sidebar and
command palette (`Ctrl/Cmd+K`). `LIVE_NAV_GROUPS` excludes unmigrated `to: '#'` entries and
sections with no live pages. `useNavGroups()` in `src/components/app-shell/nav-access.ts` then
filters both by the user's rights and each entry's optional runtime feature flag.

- Requisition navigation also counts `REQUISITION_VIEW` in the user's supervision roles, so sidebar,
  palette and breadcrumbs agree.

### Data fetching pattern

Define query options in `src/features/*/api/queries.ts` using `src/lib/key-factory.ts`.
**Default to deferred loading**: call `prefetchQuery` without `await` in the loader and put
only the data-dependent subtree inside `QueryBoundary`:

```tsx
export const Route = createFileRoute('/(protected)/_protected/facilities')({
  loader: ({ context: { queryClient } }) => {
    queryClient.prefetchQuery(facilitiesListOptions());
  },
  component: FacilitiesPage,
});

function FacilitiesPage() {
  return (
    <Workspace>
      <WorkspaceHeader>{/* renders immediately */}</WorkspaceHeader>
      <WorkspaceContent>
        <QueryBoundary
          errorComponent={FacilitiesError}
          pendingFallback={<FacilitiesTableSkeleton />}
          resetKey="facilities"
        >
          <FacilitiesTable />
        </QueryBoundary>
      </WorkspaceContent>
    </Workspace>
  );
}
```

`FacilitiesTable` reads `useSuspenseQuery(facilitiesListOptions())`.

**Block only when rendering requires the result**, such as a detail-page 404 or permission
check. Return `ensureQueryData` and provide the route's `pendingComponent`:

```tsx
loader: ({ context: { queryClient }, params }) =>
  queryClient.ensureQueryData(facilityDetailOptions(params.facilityId)),
```

- Never await `prefetchQuery`; it would block navigation. Use it for fire-and-forget work
  because it handles rejected requests internally; unawaited `ensureQueryData` does not.
- Put `QueryBoundary` (`src/components/app-shell/query-boundary.tsx`) above suspended subtrees.
  It combines `Suspense`, `CatchBoundary` and query reset. `useSuspenseQuery` throws errors;
  without this boundary they replace the whole page through the route's `errorComponent`.

### Feature-based modules

Features live in `src/features/<name>/`:

| Path | Responsibility |
|---|---|
| `api/api.ts` | HTTP calls through `src/integrations/axios.ts` |
| `api/queries.ts` | Query options: query function and key |
| `components/` | Presentational components |
| `lib/types.ts` | Feature types |

Shared utilities, types, constants, config and query keys belong in `src/lib/`. Stock event
screens share editor pieces within `src/features/stock-events/`.

**Features never import other features except `reference-data`.** Move shared code to a
shared folder, or compose features in `src/routes/` and pass data as props. Routes may import
any feature.

`src/features/reference-data/` contains lookups for facilities, facility types, programs,
supervisory nodes, processing schedules, roles, products, stock organizations and reasons,
plus the zone filter (`toZoneOption`) and program filter (`toProgramFilter`) helpers in its
`lib/`. It imports no other feature. Keep management screens in their own features. When
their list uses a lookup's endpoint, reuse that query and widen its type, as Roles and
Reasons do.

- Sign-in requisition preloads use normal foreground request handling, gated by the download's
  requisition rights or supervision eligibility. Failed reads never abort sibling page lookups.
  Warm only user, roles, minimal facilities, programs and user programs at sign-in. Leave node/group
  reads to their page or the gated download. Warm route chunks at idle without running loaders.
- Cancel Home queries on navigation start; visible dashboard reads use normal foreground handling.
- Requisition pages and background access downloads share reference-data query options through
  `requisitionReferences`. Roles, minimal facilities, programs, user records/programs, nodes and
  groups stay fresh for the session; administrative saves still invalidate their keys. Foreground
  sign-in preloading fills the page cache, including on insecure origins. Keep exact grants and
  fresh upload authorization separate from cached picker references.
- Requisition lookups include requisition groups, processing periods, a program, currency settings
  and products and approved products by id and version.

- Product lookups: `orderablesSearchOptions`, `orderablesByIdsOptions` and
  `orderablesByTradeItemsOptions`, all under `queryKeys.orderables.list` so saves refresh them.
  Trade-item lookups keep only each product's latest version from the server's version list.
- `fetchOrderablesByIds` and `fetchLotsByIds` send at most 100 ids per request and read every
  page, avoiding oversized URLs.
- `userRecordOptions` and `userProgramsOptions` read the signed-in user's record and programs;
  keep their keys separate from the Users page's richer detail.
- `validDestinationsOptions` and `validSourcesOptions` read every page through
  `fetchValidAssignments`, under `queryKeys.validDestinations.all` and `validSources.all` so
  admin saves refresh them. `reasonsOf` keeps visible reasons of one category and, optionally,
  one type.
- `approvedProductsOptions` reads one page of a facility's approved products for a program; it
  has no sort, and name and code are separate filters. `lotsByTradeItemsOptions` reads every
  lot of the given trade items. `facilityOrderableFulfillsOptions` maps a facility's products
  to those they can fulfil.
- Stock event screens choose products through `EventKindConfig.products`: Adjustments, Issue and
  Unpack read legacy's v2 stock list and resolve its cards' products and lots through the id
  lookups above; Receive pages approved products and offers every lot of the picked product's
  trade item. Stock-card filters take `(cards, today)`; Unpack keeps expired kit lots.
- Every event kind sets `columnFit`, `measuredFitKeep`, `products`, `print`, `newLots`,
  `download`, `drafts`, `contents`, `confirmation`, `scanning`, nullable `reasons` and nullable
  `eventOrigin`. `lockedDefaultReason` fixes the Issue and Receive reason. `stockCardPickerExpiry`
  shows expiry for Issue, and `keepStockCardBatchField` keeps the Adjustments batch picker visible.
  `reasonComments` enables reason remarks. `counterpartyCommentName` restricts comments to named
  assignments that also allow free text.
  Components read policies, never kind names. Unpack has no routes in this fork. Its retained code
  expands fresh kit contents, verifies runtime reason ids against the reasons list,
  uses simple confirmation and omits
  origin/signature. Other kinds keep signature confirmation; Issue and Receive retain printing
  and Receive retains new lots.
- Picker and editor text comes from kind copy, including `noProducts`. Receive's empty unfiltered
  list describes approved products; a typed search with no hits keeps No Matching Products.
  Stock event discard guards pass `pending` during refresh and posting.

### Internationalization (i18next)

Catalogs are runtime-fetched static assets in `public/locales/<lang>.json` using
`i18next-http-backend`. Deployments can correct strings without rebuilding.
`src/index.tsx` awaits `initI18n()` before rendering, so raw keys never paint.

- Use flat keys, such as `"users.title": "Users"`, never nested objects. Both `keySeparator`
  and `nsSeparator` are `false`. Use ICU MessageFormat for plurals/selects.
- `src/types/i18next.d.ts` type-imports `public/locales/en.json` for key checking. Keep keys
  alphabetically sorted with `pnpm sort-messages`, enforced before commits.
- A new language needs its catalog, a `LANGUAGE_METADATA` entry with `dir` in
  `src/lib/config.ts`, and a `DATE_LOCALES` entry in `src/lib/date-locale.ts` (type-checked).
- When `en.json` changes, use `sync-translations` to remove stale keys, translate missing
  keys and preserve existing translations across catalogs.
- Store translation keys in Zod messages (`src/features/auth/lib/types.ts`). Resolve them
  with `t()` during render so existing errors follow language changes.

### Right-to-left support (RTL)

**Every screen must work in both directions.** The Malawi fork enables English only. Other
locale catalogs and RTL support stay for core merges.
`components.json` has `"rtl": true`, so `shadcn add` generates logical classes.

Direction follows language, never a separate setting. `LANGUAGE_METADATA` declares `dir`;
`getTextDirection()` handles region fallbacks (`ar-EG` is RTL). `TextDirectionProvider` in
`src/components/i18n/text-direction.tsx`, mounted by `src/index.tsx`, sets HTML `lang`/`dir` in a
layout effect before paint and supplies Base UI's `DirectionProvider`, including portals.

#### Rules for writing components

**Use logical direction utilities**, with the physical-side exceptions below:

| Instead of | Use |
|---|---|
| `ml-*` / `mr-*` | `ms-*` / `me-*` |
| `pl-*` / `pr-*` | `ps-*` / `pe-*` |
| `left-*` / `right-*` | `start-*` / `end-*` |
| `border-l` / `border-r` | `border-s` / `border-e` |
| `rounded-l-*` / `rounded-r-*` | `rounded-s-*` / `rounded-e-*` |
| `text-left` / `text-right` | `text-start` / `text-end` |
| `space-x-*` | `gap-*` on a flex/grid parent |
| `slide-in-from-left/right` | `slide-in-from-start/end` |

- Pass raw values to `t()`; never isolate them manually. `IsolatingICU` in
  `src/lib/isolate-values.ts`, used by `src/integrations/i18n.ts`, isolates plain `{value}`
  interpolations so names/codes retain their order in Arabic. Select, plural, number and
  date values are unchanged.
- Flip reading-axis icons with `rtl:rotate-180`: chevrons, arrows, `LogOutIcon`, `PanelLeftIcon`.
  Do not flip undo, search or chart icons (`RotateCcwIcon`, `SearchIcon`, `TrendingUpIcon`).
- Base UI floating components (tooltips, dropdowns, popovers) use logical `side` values:
  `"inline-start"` / `"inline-end"`.
- Classes matching physical `data-[side=left/right]` values stay physical, including select
  and dropdown slide animations.
- `Sidebar` and `Sheet` have physical `side` props; their borders, rail offsets and enter/exit
  translates must stay physical too. `AppSidebar` chooses its side with `useDirection()`.
  Revert migrations that logicalize `group-data-[side=left]:border-r`, offcanvas rail offsets
  or the sheet's `data-[side=right]:border-l` and translates.

#### Checking a change

Temporarily enable Arabic in `SUPPORTED_LANGUAGES` without committing the override.
Run `pnpm dev`, switch to العربية and walk the changed screen. Check padding, borders,
directional icons and portalled popovers/tooltips.

### Deployment and the base path

The app runs beside legacy under `/v2`, routed by Consul KV. See the
[deployment guide](docs/deployment/deployment.md).

- Never hardcode an absolute path to a `public/` asset. Use
  `` `${import.meta.env.BASE_URL}olmis.png` ``; `BASE_URL` ends in `/`. Vite rewrites HTML
  assets but leaves TS/TSX string literals unchanged.
- `VITE_BASE_PATH` is a build input, compiled into asset URLs. Router `basepath`, i18next
  `loadPath`, assets and new app URLs must derive from `import.meta.env.BASE_URL`, never
  assume `/`. The shared API remains at `/api`; see Environment Variables.
- Some servers use plain HTTP. Use `randomId()` (`src/lib/random-id.ts`), never
  `crypto.randomUUID()`, which insecure pages lack. `isSecureOrigin` (`src/lib/secure-context.ts`)
  keeps device drafts and offline services off there; stock events post directly.

### Design-system linting (shadcn/lint)

Oxlint hosts `@shadcn/lint`, which checks restyling, raw colors, arbitrary values and unknown
classes. It is a JS plugin and cannot run under Biome. `.oxlintrc.json` disables other Oxlint
categories; Biome owns general linting and formatting. **All six shadcn rules stay at `error`,
gate CI and must have zero findings.**

**Never pass `className` to shadcn components**, including spacing and layout. `no-restyle`
has no allowlist. Add a variant in `src/components/ui/`, or put layout classes on a plain
wrapper. Skeleton sizes always belong to the surrounding layout. Existing variant props
are defined in the typed components; reuse them before adding another. `TabsList wrap="column"`
fits odd tab counts; `wrap="md"` fits short labels. Page tabs use `TabsList size="lg"` (36px);
dialogs keep the default. `Button variant="destructive-solid"` and
`"destructive-outline"` mark the current and other invalid pages in the pager.
`Button variant="warning"` and `"info"` match notice actions to their Alert tones.
`Button variant="warning-ghost"` marks Back To Legacy.
`DialogContent size="2xl"` (64rem) fits a one-line summary table of six columns;
`size="table"` (36rem) fits a short form above a compact five-column table.

`src/components/ui/` defines the variants and is excluded from design-system and Biome
linting. Editing these generated files is expected here.

**Preset changes and `shadcn add` overwrite customizations.** Run `pnpm tsc --noEmit` and
reapply missing variants to the new files. Preserve `DialogCloseLabelProvider` in
`dialog.tsx`, supplied by the root route with translated close-button text. Also check these
edits, which have no prop for TypeScript to detect:

| File | Required customization |
|---|---|
| `dialog.tsx` | Keep the app `@/components/shared/page-visibility` dependency, hidden portal state, release after visible close and `useTopmostModal` wiring |
| `sheet.tsx` / `dropdown-menu.tsx` / `popover.tsx` / `select.tsx` | Keep page-visibility gates and close transient overlays when the page hides |
| `popover.tsx` | Pass the `anchor` and `collisionAvoidance` props to the positioner; keep auto-width content within the available height |
| `alert-dialog.tsx` | Keep the page-visibility gate, retained close target and `useTopmostModal` wiring. DiscardChangesDialog opts out of the visibility gate so navigation and logout remain answerable. Preserve the `destructive` and `warning` media variants, the `lg` size and header/media/title `group-not-data-[size=sm]` classes so large dialogs retain the default layout |
| `breadcrumb.tsx` | Keep Breadcrumb `min-w-0`, BreadcrumbList `flex-nowrap whitespace-nowrap`, BreadcrumbPage `truncate`, BreadcrumbSeparator `shrink-0`, BreadcrumbItem `current` prop and no sr-only "More" in BreadcrumbEllipsis |
| `dropdown-menu.tsx` | Preserve the warning item variant for Back To Legacy |
| `command.tsx` | Keep disabled items muted without lowering their explanation opacity |
| `dialog.tsx`, `alert-dialog.tsx`, `sheet.tsx` | Preserve covered-parent shrink, dim and blur styles, reduced-motion support and explicit body portal containers |
| `checkbox.tsx` | Indeterminate minus in checked colors; dim on Base UI's `data-disabled`; `surface="background"` keeps an opaque box on tinted card rows |
| `skeleton.tsx` | Keep `inline`, which renders a span so placeholders can sit inside text such as `WorkspaceDescription` |
| `input-group.tsx` | Preserve `size="sm"` (28px), `size="lg"` (36px) and `InputGroupAddon width="label"` so long filter labels leave room for the date |
| `input.tsx` | Preserve `controlSize`, `sizing` and the exported `InputSizer` width formula; `text-sm` at every width (also `textarea.tsx`), as `index.html` stops iOS focus zoom |
| `calendar.tsx` | Pass `CalendarDayButton`'s ref to `Button` for keyboard focus; keep `components` parts module-level and memoize DayButton, so re-renders never remount the calendar mid-click |
| `select.tsx` | Default `alignItemWithTrigger` to `false`; the list grows to its longest option (at least the trigger and 9rem), wrapping only past the screen |
| `button.tsx` | Dim both `data-disabled` and `:disabled`, including `focusableWhenDisabled` |
| `button.tsx` | Keep warning and `warning-ghost` tints on hover with `tone="sidebar"` |
| `button.tsx` | Preserve `wrap="normal"` for wrapping action labels in cards |
| `button.tsx` | Preserve `align="between"` for labels with end-aligned values |
| `alert.tsx` | Preserve `actionLayout="flow"` for actions below the text, `actionLayout="inline"` for an end-aligned action beside the text in wider workspaces and below it on narrow screens, and `actionLayout="inline-start"`, which places it start-aligned under the text on narrow screens |
| `badge.tsx` | Preserve `wrap="normal"` for wrapping badge labels |
| `sonner.tsx` | Use `useResolvedAppearance()` from `src/lib/appearance.ts`; no next-themes. Keep status descriptions in the toast tone and default descriptions muted |
| `chart.tsx` | Lay out SVG LTR so Arabic labels fit their gutter; localize tooltip numbers |
| `avatar.tsx` | Overlap `AvatarGroup` with logical `-ms-2`, not `-space-x-2` |
| `sidebar.tsx` | Keep both menu button variants free of `aria-disabled:pointer-events-none` so connection-dependent entries remain clickable offline |
| `table.tsx` | Keep TableFooter `sticky`, opaque headers and zero-spacing separate cell borders with `scroll="both"` so sticky dividers and measured end offsets stay gapless, TableCell `rowHeader`, and TableHead/TableCell `sticky="end"` with CSS-variable logical offsets and end-pin data attributes |
| `table.tsx` | Preserve `width="columns"` with explicit colgroup minima and full container width, `TableHead width="patient"`, footer scroll padding and single-pixel sticky dividers |
| `table.tsx` | Preserve TableRow `drag` with transform/transition from CSS custom properties and `data-[invalid]:bg-destructive/10` for invalid draft lines |
| `combobox.tsx` | Keep page-visibility gates and close transient overlays when the page hides. Keep `ComboboxChip` at `max-w-full min-w-0` so long tags truncate. Preserve full-width wrapping `ComboboxChips`, disabled styling and `size="lg"` (36px minimum); virtual lists accept single or multiple values and scroll keyboard highlights into view. Keep the ScrollArea `ScrollBar` in `ComboboxList`; omit scroll hints when there are no filtered options |
| `tabs.tsx` | Keep TabsList `size="lg"` 36px triggers and the stacked `wrap="column"` list's start-aligned, full-strength labels |
| `tabs.tsx` | Keep `TabsItem` and `TabsClose`: a closable tab's button sits beside its trigger, which reserves end padding, never nested inside it |

### Integrations

`src/integrations/` owns Axios, TanStack Query/Router and i18next singletons. Dev requests to
`/api` and `/localeSettings` use the Vite proxy (`localhost:8080` unless configured).

Resolve write and action failure text with `apiErrorText` and omit the alert or toast when it
returns `null`. Call `reportApiError` at the failure boundary, outside render, and map field
refusals with `fieldErrorFor`.

### UI components

Generate shadcn components in `src/components/ui/` with
`pnpm dlx shadcn@latest add <component>`. Check RTL exceptions and customizations above.
`cn` comes from the `cn` package, re-exported by `src/lib/utils.ts`.
Put other shared components in the folder that fits (`app-shell/`, `workspace/`, `display/`,
`pickers/`, `auth/`, `i18n/`, `shared/`, `data-table/`, `form/`, `form-dialog/`,
`valid-assignments/`), never at the `src/components/` root. A component one feature uses lives
in that feature. Test helpers live in `src/test-utils/`.

### pnpm settings

pnpm is pinned by `packageManager` in `package.json`. Put settings such as `allowBuilds`
(formerly `onlyBuiltDependencies`) in `pnpm-workspace.yaml`, not a `pnpm` key in
`package.json`. pnpm 12 rejects unrecognized workspace settings.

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
- **Human docs**: `.md` files under `docs/<topic>/`, indexed in `docs/README.md`. Never use a
  PDF as the source. Coding guidance belongs here.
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

## Page layout

App-shell pages compose `src/components/workspace/workspace.tsx`:

```tsx
<Workspace>
  <WorkspaceHeader>
    <WorkspaceHeading>
      <WorkspaceIcon><ClipboardListIcon /></WorkspaceIcon>
      <WorkspaceTitle>{t('requisitions.title')}</WorkspaceTitle>
      <WorkspaceDescription>{t('requisitions.description')}</WorkspaceDescription>
    </WorkspaceHeading>
    <WorkspaceActions>
      <Button size="lg">{t('requisitions.create')}</Button>
    </WorkspaceActions>
  </WorkspaceHeader>
  <WorkspaceContent>{/* page body */}</WorkspaceContent>
</Workspace>
```

- Parts take `children`, no boolean props or `renderX` callbacks. Every page includes a
  one-sentence `WorkspaceDescription`; omit unused icons/actions. Below `@xl/main` the
  description is screen-reader only and the title centres on the icon. `Workspace` and
  `WorkspaceFooter` accept `width="narrow"` for settings or short stock-program tables,
  `width="form"` (42rem) for one-column forms such as Create Orders,
  `width="large"` (84rem) for tables slightly wider than the default, such as Supervisory
  Nodes, and `width="wide"` for uncapped tables. `Workspace layout="viewport"` fills the space
  below the app header; dashboard frames flex within it so recovery actions stay on screen.
- Stock event pending views use the real icon, description, cached title or title-height placeholder,
  disabled picker/toolbar, empty table or empty card list and sticky footer. Stock program
  skeleton actions reserve the real translated Button size. Wrap program, status and action
  text between words.
- Header actions use `size="lg"` and are direct children of `WorkspaceActions`, so each
  stretches on narrow headers. Loading skeletons render one block per button.
- Draft editors put the muted, sticky `WorkspaceFooter` immediately after `Workspace` as a
  sibling, aligned with the page. Cancel sits at the start, Save at the end, both `size="lg"`.
  Both return to the originating list with page/sort/filters supplied by the opening link
  in history state. Settings opened
  without a list stay put: Cancel restores saved values; Save keeps the page open.
- Shared tab headers live in the layout through `WorkspaceTabs` inside `WorkspaceSlots`.
  Use `WorkspaceFooterPortal` (`src/components/workspace/workspace-tabs.tsx`): `narrow` by default,
  `width="default"` for full-width editors. Tab switches must not remount the header.
  Tab-specific actions use `WorkspaceActionsPortal` into `WorkspaceActionsSlot`.
- Toasts appear just below the app top bar at the top end corner, tinted by kind. Keep the
  Toaster's fixed header offset on desktop and phones; page actions and scrolling never move it.

`Workspace` derives breadcrumbs from `NAV_GROUPS` through `getNavTrail()`:

- Keep breadcrumbs on one line: retain Home and the current page, collapse middle crumbs by
  container width and truncate the current label.
- A live nav route gets Home / Section / Page; descendants add `staticData.crumbKey`, with
  linked parents. `staticData.crumbParentSearch(search)` carries list search into the last
  linked crumb, retaining filters on reload/shared links.
- A non-nav page with `crumbKey` gets Home / its crumb. Home and non-nav pages without a
  crumb have no breadcrumbs.
- `useAccountLinks()` (`src/components/app-shell/nav-access.ts`) supplies rights-filtered Profile
  and `/settings` links to the avatar menu, palette and sidebar, immediately below sidebar Home.
- Workspace parts/breadcrumbs accept no `className`; add a variant for a different treatment.

Signed-out pages compose `src/components/auth/auth-card.tsx`: `AuthPage` with the page title;
`AuthHeader` with `AuthTitle` and `CardDescription`; `CardContent` with `AuthForm`, fields,
`AuthSubmit` and optional `AuthLink`. When a confirmation replaces a form, pass `focus` to
`AuthTitle` for keyboard and screen-reader focus.

## List pages

Follow `src/routes/(protected)/_protected.administration.users.tsx` for server-paged lists.

**URL and requests:**

- Page, size, sort and filters are search params validated with `tableSearchSchema()`,
  `textFilterSchema` and `dateFilterSchema` from `src/lib/table-search.ts`. Invalid values
  fall back to defaults; defaults stay out of the URL. Prefetch from `loaderDeps`.
- Use `useTable` with `manualPagination`, `manualSorting` and the server's `rowCount`.
  `useTableSearchState()` connects to the URL. Compute changes from the latest search,
  never the rendered copy. Sort/filter/size changes return to page 1.
- If the endpoint cannot page/sort, fetch all records once and filter/sort/page locally
  under the same URL state. Clamp pages past the end; no suspension on later pages.
  Roles (`GET /roles`) and Programs (`GET /programs`) are examples.
- **Support backend services on master.** Never depend on branch-only endpoints/parameters.
  Preserve legacy API limits: `GET /orderables` has separate code/name filters, so offer
  Search By Name in the toolbar and Search By Code inside Filters.
- Loading tables never call `useDeploymentTimeZone` or other suspending hooks; build their
  columns with a fixed time zone.
- Keep the toolbar outside `QueryBoundary`. Rows read `useDeferredValue(search)`;
  first load shows `DataTableSkeleton`, later requests keep dimmed existing rows until ready.
  Filter typing replaces history; paging/sorting add entries for Back navigation.

**Responsive tables:**

- Requisition grids pin Skip, product code and name at the inline start, with matching opaque header, body
  and category surfaces. Requisition editor cards end-align Skip and Losses And Adjustments like other
  values, show errors only through tooltips and put the draft status directly below the tabs.
- `TableRow`, `TableCards` and `CardListItem` accept per-row `tone`: `skipped` keeps full-strength
  text on grey; pair `shortfall` warning tint with a labelled icon. `CardListItem` also accepts
  `invalid`, which takes precedence over other row tones.
- At or above `CONTAINER_WIDTHS['2xl']` (672px), stock event editors use tables. Below it they
  use cards. Issue, Receive and Unpack use `columnFit: 'measured'` only for the table to hide
  optional columns by measured fit because translated inputs make pixel thresholds language
  dependent. `measuredFitKeep` lists
  columns the fit must keep: Unpack keeps `productCode`; other kinds use `[]`. View can still
  hide kept columns. Unpack hides Pack Size, Total Quantity and Expiry in that order, then scrolls
  sideways if the readable columns still do not fit. With draft lines but no filter
  matches, keep fitted visibility and the last rendered column widths until rows return. Their
  quantity inputs fill their cell while reserving a character-unit minimum based only on their
  translated placeholder, with room for at least five digits; extra digits scroll inside the input.
  The editable date column reserves the deployment format and calendar button. The read-only Expiry
  column measures all 12 months in the page language. Quantity sizers live once in the column
  header for every stock event layout; VVM select and editable date sizers serve measured layouts. Every header also reserves its cells' minimums (Product, the translated
  no-lot labels in Lot Code, Expiry months, comments, VVM, Date, Remove) and Receive decides VVM
  from its offered products, so Adds never resize columns. Adjustments keeps full-width inputs, with each quantity input reserving its placeholder
  and at least five digits. At or above 672px, the table scrolls sideways when its column
  minimums do not fit.

- Tables draw vertical column dividers by default.
- List action columns show a visible translated heading. Remove-only draft editor columns may
  keep a visually hidden heading. Single-line table headers truncate within
  their column with an ellipsis and expose the full label on hover; sort icons remain visible.

- Exception to one-line headers: the requisition and batch approval grids wrap header labels
  between words, up to three lines, with an info icon tooltip for template definitions.

- Yes/no and active/inactive cells use `FlagBadge` (`src/components/shared/flag-badge.tsx`): a
  success check or destructive cross, always with its label.

- Use content width, never viewport breakpoints such as `md:`. Define lower-priority columns
  with `hideBelow` (container size or pixels) or `defaultHidden`; see `USER_HIDEABLE_COLUMNS`.
  Combine `useElementWidth()`, `useColumnVisibility()` and `useStoredState`. User choices
  override defaults; Reset Columns clears them. Share visibility across table, skeleton and
  View menu.
- Column widths (`meta.className`) and toolbar use `Workspace`'s `@container/main`, such as
  `@xl/main:w-2/5` and `@2xl/main:w-72`. Pagination uses the card's `@container/table`: current
  page plus up to three on each side, only current on narrow tables. Links accept sizes 1-100.
  `isPageInvalid` turns pages holding invalid rows red, with no icon: solid for the current
  page, outlined for others, and named "Page N: " plus the `invalidPage` label. A page that marks
  rows clears each mark as soon as its cause is fixed, so the pager follows live.
- Stock On Hand is the model for phone cards, also used by Stock Card and Transaction History.
  Use `useCardLayout` for measured layout and `useCardView` for stored visibility too
  (`src/hooks/use-card-view.ts`). Below `CONTAINER_WIDTHS['2xl']`, compose `CardList`,
  `CardListItem`, `CardBand`, `CardRows` and `CardListSkeleton`
  (`src/components/display/card-list.tsx`). Stock On Hand gives each product a card with its lots as
  bands (lot label, View) over `SettingsItem` rows; Stock Card
  uses a date band, Transaction History a band with the document number (or date) and View.
  Details use a product band. Reverse ticks a line from anywhere in its band (`CardSelectBand`),
  which tints, and enables the card's reason field. Cards ignore width defaults, so stored View
  choices apply; every visible detail is a row, `EMPTY_VALUE` when empty. View passes
  `layout="cards"` (Toggle Details). Use `usePageStart(key, cards)`
  (`src/hooks/use-page-start.ts`) for the pager wrapper and navigation options;
  `usePagedTableSearch` wires it into `useTableSearchState` for URL-paged tables. Each new card
  page opens at its first card below the header; filters and past-end clamps never request a
  scroll. Confirm Reversal cards collapse behind `CardToggleBand`, showing the stock change in
  the band; every card starts collapsed and the dialog's cards have no shadow.
  Stock program pickers for Issue, Receive, Adjustments, Unpack and Physical Inventory use one
  card per program, with program and action in the band; Physical Inventory adds a Status row.
  Issue, Receive, Adjustments and Unpack editors use one card per line, with the product label
  and Remove trash button in the band. `productLabel` from
  `src/features/reference-data/lib/products.ts` formats `name - displayUnit`; bands append `(code)`.
  Picker options show the name only and lot options the code only, as legacy. Lot pickers
  become searchable at ten choices. Read-only
  rows show Pack Size, Lot Code with the table's no-lot text, Expiry and Stock On Hand;
  Total Quantity follows Quantity. `CardControlRow` (`src/components/display/card-list.tsx`) pairs
  labels with centred controls for counterparty and comments, reason and comments, VVM and
  Date, and Quantity; in Packs its row is `width="wide"` and shows `[Packs] + [Doses]`.
  Measured fit and `measuredFitKeep`
  apply only to the table. Pending editors show the same empty card list.
  Physical Inventory drafts put category headings between product cards, with each lot and
  its action in a band, using the table's No lot defined text. Rows show Pack Size, Expiry,
  Stock On Hand, Current Stock, VVM, Reasons and Unaccounted. Multi-lot products add a Total
  section matching the table summary. Add Products dialog lines use flat cards with inline errors.
  Every table switches to cards below 672px. Other tables use `TableCards` and
  `TableCardsSkeleton` (`src/components/display/table-cards.tsx`) over the same TanStack table: the
  `title` column and the `actions` cell form the band; every other visible column is a row labelled
  by `meta.label`. Text cells use `CellText` (`overflow="nowrap"` for scrolling tables, `"clamp"`
  for two lines, `"wrap"` for full text wrapping between words), which wraps in full in cards;
  `TableCards` bolds the band title. It calls each column's `cell` directly, so cells must not call hooks and must return `null` or `''` when empty
  to show `EMPTY_VALUE`. Return `false` only to omit a disabled, row-specific detail in cards.
  Sortable card lists pass `sort` to `DataTableViewOptions` from `searchSort`
  (`src/lib/table-search.ts`); lists without a View menu show it only as cards. Sorting adds
  history. A `select` column turns the band into `CardSelectBand`, with a Select Page control
  above the cards; `heading` renders group rows as headings, as on product Facility Types.
  Administration row action cells render `RowActions` with one `actions` list: one or two actions
  stay as icon buttons; more than two use one "..." menu, including in cards. Stock recovery
  keeps `variant="menu"`. Stock and requisition main actions may remain labelled one-click
  buttons with secondary actions beside them. Other cells read `useInCards()`. Card band actions
  use `CardActions`
  (`src/components/display/card-actions.tsx`), given as data: outline icon buttons with a tooltip
  and the table's accessible name, tinted `destructive` for destructive ones, inside a group named
  like the table's "..." menu (`label`, required). Pass the main action (Edit, then Configure, then
  View) first in `actions`; it sits at the band's end. Up to three show as buttons; four or more
  show two plus a "..." menu holding the rest, destructive last. Server deletes always confirm;
  draft-row removal is instant. Set `CardAction.opensDialog` to `false` for callbacks that do
  not open a dialog so menu focus returns to the trigger; omitted keeps dialog focus handling.
  Skeletons pass the same count to `CardActionsSkeleton` or
  `TableCardsSkeleton actions`. Editor and dialog tables follow the same rule. Dialogs measure
  with `useDialogCardLayout(size)` (`src/hooks/use-card-view.ts`): below 672px or once the screen
  squeezes a narrower dialog below its own width. `DialogTable` and `DialogTableSkeleton`
  (`src/components/display/dialog-table.tsx`) render flat `TableCards` in `DialogCards`: the dialog
  body scrolls forms, cards and pager as one, with no nested scroll area, and a pager move scrolls
  to the first card; filters and past-end clamps do not. Measure outside `FormDialogBody`, whose
  scrollbar would flip the layout. Requisition template Columns cards keep drag-to-reorder: the
  handle, indicator, label and Display checkbox form the band, `CardListItem drag` moves the card
  and `CardDragPreview` draws the overlay. Keep headers on one line;
  every table header uses `DataTableHeaderLabel`'s style, including loading skeletons.
- Table cells with no value stay blank. Use `tableValue` (`src/lib/empty-value.ts`) when
  normalizing missing values; `orEmpty`/`EMPTY_VALUE` is for values shown outside tables.
- Identifying/actions columns stay visible and out of View. Other columns, including status,
  may hide. Administration (reference data) keeps one or two icon actions and uses a "..." menu
  for more than two. Give action columns enough width for both icons. Stock and requisitions
  keep main actions such as View and Proceed one click away; secondary actions follow as icons
  or a secondary-only menu. Reserve secondary slots so the primary button does not move when
  device data loads. Draft editor line tables whose only action is Remove keep the trash icon.
- Approved exceptions: stock program picker cards keep their labelled band button on phones, and
  Physical Inventory saved lines keep the Deactivate icon beside draft lines' trash icon.
- Put Create at the toolbar's end, after View.

**Filters and states:**

- Every toolbar follows one layout: one text search first and always visible, then one
  `DataTableFilters` button holding every other filter, then View, Print and Create at the end.
  Where the API filters code and name separately (Products, Stock On Hand), Name stays visible
  and Code goes inside. Selects, comboboxes, dates, switches and secondary text such as Lot Code
  go inside too. No search means the button stands alone; no other filters means no button.
  Physical Inventory puts Keywords inside Filters because its progress bar leads the toolbar.
  Requisition Full Supply leads with a visible Show Skipped Items checkbox, as legacy, then Filters
  holding the product search, then one Skip Lines menu (All, This Page, None).
  Fulfill Orders keeps its Recently Ordered / Oldest Orders sort select beside Filters as an
  approved shortcut for Date Created sorting. Wrap toolbars in `DataTableToolbar` (`align="end"` for unit/View rows).
- Page-level controls (header actions, toolbars, pickers and Add buttons above child tables)
  pass the `lg` size: 36px at every width, with h-9 skeleton blocks. Controls in table rows
  stay `sm`; those in cards, dialogs and the Filters popover keep the default. Never resize
  shadcn controls from a parent.
- `DataTableFilters` badges the count of its own active filters and offers Clear Filters for
  them only, as a `destructive` Button. Fields apply live, without an Apply button. Pending
  toolbars render it disabled. Text typed in a Filters popover field still waiting to apply is
  applied when the popover closes; Clear Filters discards it. Page-level search drops unsent typing
  on navigation.
- Short fixed lists use `DataTableSelectFilter`, with `allLabel` when legacy offers All.
  Long lists use searchable `DataTableComboboxFilter`; optional `description` follows labels
  in muted text.
- Server-search filters pass `onSearch` and display `options` as given. Fetch only on first
  opening; retain the picked option, using its own lookup for linked selections. `status`
  announces listed/matching counts and that typing finds more. Products on Lots is the example.
- Date filters use `DateFilter`; pair `earliest`/`latest` for from/to bounds.
- Cover rows, loading skeleton, empty and error with retry. Distinguish no records from
  no filter matches; the latter has Clear Filters.

**Selection and reports:**

- Convert To Order keeps ticks across filter changes, as legacy; filters close only its dialogs.
- Approve Requisitions uses the header checkbox to select or clear the page, with no separate
  Select All / None control. Keep the toolbar Newest/Oldest Authorized select.

- Use `selectionColumn()` (`src/components/data-table/data-table-selection.tsx`); the header
  picks the page. Preserve selection across pages by id and name for confirmations.
- Filter changes clear selection and close confirmations. `useFilterScoped` prevents stale
  visible rows from changing selection or opening deletion. Name each checkbox with every
  distinguishing row detail.
- Render `DataTableSelectionBar` after the table with count, Clear and actions: one line, info
  tint, outline Clear; actions label through `SelectionBarLabel` with `full` and `short` text so
  the bar stays on one line on phones. `placement="footer"` renders it after `Workspace` instead:
  a muted sticky band aligned with the default page width, shown only while rows are selected,
  with `lg` buttons and a default-variant main action, as on Approve Requisitions. Selection
  stays out of the URL. Bulk delete awaits every request, reports failures and focuses the
  list after rows/bar disappear; see Valid Destinations.
- PDF actions use `usePrintReport` (`src/hooks/use-print-report.ts`) for permission checks,
  user-change guards and toasts. Render the page's Button; `onReport` starts delivery in its
  click handler. Stock Card's `openReport` opens a waiting tab synchronously and downloads if
  blocked/closed; Stock On Hand uses `downloadFile`. Use `fetchReport`
  (`src/lib/fetch-report.ts`) for blobs and JSON error decoding.
- `usePrintReport({ serverAuthorized: true })` trusts a loaded record's server authorization when
  viewers may lack a facility grant.

### The data-table components

`src/components/data-table/` must move unchanged into the SolDevelo shadcn registry:

- Import only stock `@/components/ui/` primitives, `@/lib/utils`, `@tanstack/react-table`,
  `lucide-react` and sibling files. No hooks, other lib modules, features or i18next.
- Avoid app variants such as `Button tone`. Allowed exceptions: `SelectTrigger width`,
  `Table density/layout/width/scroll`, `TableCell rowHeader`, `TableHeader surface`,
  `TableRow pinned/surface`,
  `TableHead`/`TableCell sticky` (end-pinned Actions through `meta.sticky`),
  `DropdownMenuContent width`, `Button width/align`,
  `ComboboxInput width/clearLabel`, `InputGroup size="lg"`, `PopoverContent width`, `Skeleton fill`,
  `Button variant="destructive-solid"` and `"destructive-outline"`. `TableCell rowHeader` becomes
  `<th scope="row">` in the registry. Other exceptions become plain `className`s;
  `Button align="start"` becomes `justify-start font-normal`; `InputGroup size="lg"` becomes `h-9`. `selectionColumn` ships the checkbox's indeterminate-minus
  customization too.
- Dialog, AlertDialog, Popover, Select, Combobox, DropdownMenu and Sheet import the app
  `@/components/shared/page-visibility` gate, whose context defaults to false. Dialog and
  AlertDialog also import `@/components/shared/topmost-modal`. Both app imports are accepted
  exceptions. Strip the app wiring when moving these primitives into the registry.
- `isRowInvalid` row tint depends on app `table.tsx` aria-invalid styling; carry that styling
  into the registry.
- Text comes from `DataTableLabelsProvider` (English defaults); the shell's
  `TranslatedDataTableLabels` supplies `data-table.*` translations.
- `DataTable` and `DialogTable` accept `heading` for full-width group rows; `DialogTable`
  passes the same headings to phone cards. `useDialogCardLayout` also accepts `2xl`.
- `DataTable` and `DataTableSkeleton` share column metadata: `density="comfortable"` by
  default, `default` for compact tables needing room, `compact` for tighter cell padding;
  `layout="fixed"` by default, `auto`
  for content-sized columns such as bin cards. `DataTableSkeleton pagination="none"` omits
  the pager placeholder for unpaged tables; pagination defaults to `"default"`.
- Columns holding a button or inline control set `meta: { skeleton: 'control' }`, so loading rows
  reserve a 28px block and keep the real row height. Pending headers use the real icon, title and
  description, with a placeholder only inside `WorkspaceTitle`/`WorkspaceDescription` when the
  title needs data; Stock On Hand's View link passes `cardHasLot` so Stock Card's skeleton
  draws the lot rows only for lots.
- URL/table state stays in `src/lib/table-search.ts` as app glue.

TanStack Table is **v9**: use `useTable` and `dataTableFeatures`, never v8 `useReactTable`.
Version-matched guides live in `node_modules/@tanstack/react-table/skills/`.

## Forms and dialogs

Nested modals use the shared popup defaults: Base UI's `data-nested-dialog-open` slightly
shrinks, dims and blurs the parent while its content stays mounted. Keep child portals sharp;
do not add feature-specific offsets, clipping or hidden parent content. Respect reduced motion.
Child modal roots belong under their parent root in the React tree, even when portalled;
sibling roots cannot activate native nesting. Keep HTML forms separate. Sequential dialogs
replace one another rather than stacking. Global interruptions and page guards can have
sibling roots; shared popups also use Base UI's standard `aria-hidden` on themselves or their
portal ancestors to style covered modals consistently. Shared modal portals default their
public `container` to `document.body`, preserving React nesting while preventing a new global
prompt from inheriting a covered ancestor portal's `aria-hidden`. Preserve caller overrides.

**Choose the container:**

- Use a dialog for a few fields and one save; a page for tabs, child tables or multiple steps.
  Add/Edit User is a dialog; Edit User Roles and facility editors are pages.
- Facility editors keep one draft above tabs, use `?tab=`, and open the first invalid tab on
  save. Add children through an Add button above their table opening `FormDialog`, never
  inline fields. Every field, including descriptions/tags, occupies one column of the
  two-column grid. Lookup fields each get a `QueryBoundary`. Footer Save targets the form's
  `form` attribute so Enter submits.
- Save immediately without an extra confirmation, even if legacy asks. Confirm only when
  the save affects other records, such as changing a role held by users.
- Dialog state belongs in the URL (`?user=new` / `?user=<id>`). Opening adds history; closing
  steps back, or replaces for a directly linked dialog. Use
  `useSearchNavigation<PageSearch>(CLOSED_DIALOGS)` (`src/hooks/use-search-navigation.ts`).
- Create Orders uses one required Requesting Facility multi-select with removable chips.
  Picked options stay ticked; picking clears the search and closes the list, keeping focus in
  the input. Use the 42rem
  form with Create Order at its bottom end; Enter never creates orders.
- Inline add forms with one picker, where picking reveals no further field, drop the label
  and card: a picker with a leading icon and a placeholder naming the choice, then a separate
  Add button beside it (never attached). The row sits above the toolbar, capped at
  `@3xl/main:max-w-xl`, with a `Separator` below it. Decide from the offered list before
  anything is picked: stock event pickers use this compact row when no offered item has lots
  and keep labelled fields in a card otherwise. Receive can create lots, so it always keeps
  labelled fields; its New Lot Code and Expiry fields take their own row so Product and Add stay put.
  With editor cards (below 672px), Add New Lot opens `NewLotDialog` instead, filling Lot Code. Compose `PickerAdd`, `PickerAddField`, `PickerAddIcon` and `PickerAddButton`
  (`src/components/pickers/picker-add.tsx`); anchor the list to `PickerAddField` so it spans the
  icon. The loading skeleton repeats the layout last shown for that kind and program (`rememberedPickerLayout`), compact on a first visit.

**Whole-record saves require fresh reads:**

- Edit Facility passes fresh `saved` data to its `facility-editor.tsx`.
  Pages reading fresh records for whole-record saves, including Edit Reason, set
  `preload: false` to prevent hover-cache reuse.
- Dialogs fetch fresh on each opening: add a per-opening number from `useOpening()`
  (`src/hooks/use-opening.ts`) to the detail key, and do not prefetch it in the loader.
  Programs and Facility Types do this; Roles and Users retain one cached detail. Dialogs that
  stay mounted across openings pass the target, `useOpening(target)`, so a reopen during the
  close animation still reads fresh, as Report Categories does.
- Whole-record tabbed editors, such as Product Edit, use `fetchQuery` with `staleTime: 0`
  on loader `cause: 'enter'`, cached data on `stay` (tab switches), and `preload: false`.
  Each save rereads the record and applies only its own change (`saveProductChange`).
- Missing records show `DialogNotFound`; other load failures show `DialogLoadError`, both
  from `src/components/display/dialog-parts.tsx`. Switch placeholders use `SwitchSkeleton`.

Compose dialogs from `src/components/form-dialog/`: `FormDialog`, `FormDialogForm`,
`FormDialogHeader`, `FormDialogTitle`, `FormDialogDescription`, `FormDialogBody`,
`FormDialogFooter`, `FormDialogCancel`, `FormDialogSubmit`. Use `useAppForm` fields from
`src/components/form/form.tsx`; define shared field sets once with its `withForm`.

**Field contracts:**

| Field | Contract |
|---|---|
| `TextField`, `TextareaField`, `PasswordField` | Text, multiline text and passwords; `TextareaField maxLength` caps input, `inline` is one row; `TextField controlSize="sm"` opts into 28px controls, including inline fields; `controlSize="lg"` uses 36px |
| `NumberField` | Keep typed text; validate `wholeNumberText` (`src/lib/whole-number.ts`), including Arabic/Persian digits; read with `toWholeNumber`; `controlSize="sm"` opts into small controls |
| `QuantityField` | Keep doses, packs and remainder text in `QuantityValue` across unit switches; submit doses; `sizing="minimum"` fills the cell while reserving each input's translated placeholder minimum with room for at least five digits; `InputSizer` measures it once in the column header; `sizing="full"` uses Input's `full-minimum` mode to divide the wrapper equally while reserving the same content minimum with full input padding; `sizing="fill"` with `notation="plus"` lets card Packs inputs share a wide `CardControlRow` as `[Packs] + [Doses]` |
| `DecimalField` | Validate `decimalText` (`src/lib/decimal.ts`); read with `toDecimal`; display with `toNumberText(value, decimalMark(language))` |
| `SwitchField` | Yes/no as one row: label/info at start, switch at end; never a checkbox |
| `MultiComboboxField` | Multiple choices as chips, never a checkbox column |
| `TagsField` | Enter/Tab/blur takes the highlighted suggestion or typed text; comma adds typed text; `minLength`/`maxLength` failures show a message |
| `SelectField` | One choice from a short fixed list; opens below input (`alignItemWithTrigger: false`); `placeholder` shows when empty, unless an item's value is `''` |
| `ComboboxField` | Searchable choices; item `description` appears muted after label; `loading` puts a spinner inside the input in place of its chevron |
| `ImageField` | `undefined` keeps saved image, `null` removes it, `File` replaces it; validate `onChange` immediately |
| `FileField` | `File` selects a file; `undefined` clears it and its errors; pass translated `emptyLabel`, `removeLabel`, `accept` and optional external `describedBy`; the entire paperclip/filename row opens the file chooser, and the selected-file card takes a caller-localized `fileSize` and a destructive clear control; required validation stays in the schema |
| `DateField` | Deployment-format text with a page-language calendar; draft is `yyyy-MM-dd`, empty or invalid text; optional dates get `clearLabel` |
| `RadioGroupField` | `variant="tile"` for option grids, `variant="segmented"` for 2-3 short options, `columns="row"` for cards side by side when room permits |

- `TextField`/`NumberField`, `TextareaField` and `SelectField` accept `errorDescriptionId`
  to mark the control invalid and reference an existing visible error instead of rendering another
  error or tooltip. `TextareaField describedBy` adds a description such as a character counter.
  `ComboboxField invalid` and `describedBy` associate a separate selection field error with its picker.
- Inline and row-layout fields accept `hideErrors`. Editor line tables and delivery forms use it to hide error text, retain `aria-invalid` and
  screen-reader descriptions, and show the message on field hover or focus through Tooltip without
  adding tab stops. Invalid Submit and server failures open an AlertDialog, as Reverse does; closing
  validation focuses the first invalid field on its page. In cards, `revealField`
  (`src/lib/reveal-field.ts`) scrolls the card into view, then the field, then focuses it.
- Inline fields use `Field surface="background"` for opaque controls on selected or hovered rows.
  Textareas use `resize-none` and grow with their content. Inline `SelectField size="sm"` and
  `Textarea size="inline"` are both 28px; where they appear on tick, as on Reverse, wrap the
  cell in a fixed width rendered on every row, so ticking never shifts the table.
- Whole numbers default to Java `int` bounds. Server `long` fields pass
  `max: Number.MAX_SAFE_INTEGER`; lower bounds pass `min` and their message. Optional values
  pass `optional` and read with `toOptionalWholeNumber`.
- Decimals accept a dot or the language's comma. Reject comma before exactly three digits
  as ambiguous with thousands separators; `toNumberText` uses a dot for those values.
  Set `maxDecimals` to cap precision.
- Dates use `earliest`/`latest` calendar bounds and schema validation with `dateValue` or
  `parseEditableDate`. Input uses the deployment's numeric format from `/localeSettings` through
  `FormMessagesProvider`, with `dd/MM/yyyy` as fallback. Only date controls and their layout and filter
  helpers subscribe to the settings query. Keep the active format and spelling through edits, and
  display valid values in the deployment format after blur. Typing at the end advances through the
  format with `advanceDateText`: full parts add the next separator and impossible lead digits pad
  (day 4-9, month 2-9); paste and middle edits stay as typed. Typed and picked days share
  the calendar's 1900 to current year plus 100 range.
- Lazy-load the calendar and language (`loadDateLocale` through `FormMessagesProvider`) on mount
  and retry failed loads on open. Pointer and Tab focus open the calendar and keep typing in the
  textbox. Programmatic focus leaves it closed. The named calendar button sits at the logical
  start after any filter label and opens the calendar with focus in the textbox. Tab skips the
  calendar button. ArrowDown from the textbox enters the calendar, and Tab continues to the next
  field. Clear sits at the logical end and remains reachable by reverse Tab. Inline dates use 28px
  and `size="lg"` uses 36px.
  Required dates announce the provider's `requiredLabel` with their name. Outside forms use
  `DatePicker`. Toolbar and popover date filters use `DateFilter` from `components/pickers` to commit
  valid edits on Enter, leaving the control or closing Filters. Use localized `formatDateValue`
  (`src/components/form/date-value.ts`) for read-only dates.
- Timestamps use `formatTimestamp` with `useDeploymentTimeZone()` (`src/hooks/`). It suspends
  on reference-data's `deploymentTimeZoneOptions`, reading public `/localeSettings` and
  retaining it on failure, so both UIs use deployment time rather than the viewer's clock.
  Loaders showing timestamps start this query too.
- Field `layout` is `stacked` by default. Settings use `row` inside `SettingsList`
  (`src/components/form/settings-list.tsx`), label at start/value at end; read-only values
  use `SettingsItem`. Table fields use `inline` with screen-reader-only labels/descriptions;
  include row identity as well as the column name.
- Validate Zod schemas on `onDynamic` with
  `revalidateLogic({ mode: 'submit', modeAfterSubmission: 'change' })`: first submit, then
  every correction. `TranslatedFormMessages` in the shell supplies `FormMessagesProvider`
  with the translation-key messages described under Internationalization.
- Requisition editors validate live from the first change, matching legacy, instead of
  submit-first validation.
- Row `SwitchField`/`SelectField` accept a label-row `action`; `TextField` accepts `badge`.
  Stacked `PasswordField` puts `action` at the label's end but after the input in tab order.
  Password/confirmation pairs share `visible` and `onVisibleChange`.

Both form folders follow registry boundaries: stock shadcn primitives, `@/lib/utils`,
`@tanstack/react-form`, `lucide-react` and sibling files only; no app hooks, other lib modules,
features or i18next. Allowed variants: `DialogContent size/height/layout`, `DialogHeader spacing`,
`DialogTitle size`, `Input controlSize/sizing`, `InputSizer`, `InputGroup size`, `InputGroupAddon width`, `Field spacing/surface`,
`FieldLabel weight`, `Textarea size`, `ComboboxInput width/clearLabel/size`,
`ComboboxChip removeLabel`, `ComboboxChips size`, `RadioGroup columns/size`, `SelectTrigger width/wrap/size="lg"`,
`Button align/width/variant="warning"`, `PopoverContent anchor/collisionAvoidance/width/padding`. `InputGroup size="sm"` becomes `h-7`. Each `lg` size is a plain
`h-9` className in the registry.
`ComboboxVirtualList` and `useComboboxFilter` are accepted UI exports for virtualized fields;
keep their filtering and virtualization dependencies behind `ui/combobox.tsx`.
The app Dialog, AlertDialog, Popover, Select, Combobox, DropdownMenu and Sheet primitives
import `@/components/shared/page-visibility`, whose context defaults to false. Dialog and
AlertDialog also import `@/components/shared/topmost-modal`. Form-dialog and form-fields
inherit these accepted app dependencies. Strip the app wiring when moving the primitives into
the registry.

**Every toast has a short Title Case title and a detail sentence as `description`**, displayed
at most two lines. `Toaster` supplies the translated close button; callers never pass one.

## Barcode scanning

Behind `GS1_SCANNING`, compose `useBarcodeScan` and `ScanStatus`. The GS1 parser and stock
resolver live in `src/lib/`. Pause while dialogs are open, check cancellation before applying
pending results, and abort on unmount. Each screen supplies its own lot policy. Stock event
scanning follows the kind policy; Unpack keeps it off, as legacy.

## Facility and program picker

`FacilitySearchPicker` and its skeleton in `src/components/pickers/` share the single-facility
Search form, validation and virtualized full option list. Callers provide translated copy and
keep applied selections and drafts. The picker imports no features or auth.

Facility/program screens use `FacilityProgramSelector`
(`src/components/pickers/facility-program-selector/`).
`facilityProgramOptions` (`src/lib/facility-program-selection.ts`) builds options from the
home facility, user programs, all facilities and page grants, following legacy:

- My Facility offers home programs; Supervised offers programs granted away from home,
  then those programs' facilities, home included. Routes pass the required right's grants;
  the picker imports no auth.
- Keep edits as a draft until Search writes `mode`, `programId` and `facilityId` to the URL.
  Hide results that no longer match the draft.
- Refuse linked selections the picker cannot offer (`validSelection`); leave unavailable
  choices blank, never silently substitute. Supervised links to a home program open as
  My Facility. Auto-pick a required list's sole option.
- Load stock only for a granted pair, without awaiting picker lookups; load both in parallel.
- Like the stock event pickers, it has no card and a `Separator` below; Facility Type, Facility
  and Program each take the shared field width (`min-w-0 flex-1 @3xl/main:max-w-96`). Facility
  Type never shrinks below its labels and the row wraps when fields no longer fit.
- Screens add fields after Program as `FacilityProgramSelector` children, matched in its skeleton,
  as Create/Authorize's Regular/Emergency type. The route keeps their draft and merges it in
  `onSearch`.
- Requisition links from Create/Authorize and the approval list pass `returnState({ to, search })`
  from `features/requisitions/lib/requisition-return.ts` as history state.
  The `RequisitionReturn` union covers both list targets. The requisition page and its error back
  link return there, keeping that state across tabs, paging and dialogs (`useSearchNavigation` `keepState`).
- Stock On Hand and Transaction History show their search and Filters before Search, as
  legacy does; View, Print and the unit toggle wait for results.

## Rights and dashboards

**Render only what rights allow:**

- `permissionsOptions(userId)` (`src/features/auth/api/queries.ts`) loads permission strings
  once per session, parsed by `src/lib/permissions.ts` into names and `RIGHT|facility|program`
  grants. `RIGHTS` names the app's checks.
- Loaders await `ensureQueryData(permissionsOptions(...))` and read `.rights`; prefetch only
  allowed data and pass plain flags to features. `rightsOptions` uses `select` for components
  only: `fetchQuery`/`ensureQueryData` ignore `select`. Features never import auth; see Home.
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
- Shared guard helpers take `route`. List new helpers in the static check in `src/integrations/route-rights.test.ts`.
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
notice presentation belongs in [FM-165](plans/FM-165.md).

## App configuration

- Load branding, theme and flags from `GET /api/appConfiguration` before first render
  (`src/lib/app-configuration.ts`). Cache in localStorage; slow/missing servers fall back to
  cache, then defaults. `startApplyingAppConfiguration()` (`src/lib/apply-app-configuration.ts`)
  synchronizes title, favicon, preset tokens and light/dark class.
- `SYSTEM_SETTINGS` is off by default while the released backend lacks the endpoint.
  It is `deploymentOnly`, read solely from `config.json`, excluded from `ADMIN_FLAG_KEYS`
  so admins cannot disable Settings there. Dev also needs `public/config.json` to enable it.
  With it off, boot skips `GET /api/appConfiguration` and keeps the cached configuration.
- Deployment-name messages use `{appName}` and `useAppName()`, never hardcoded "OpenLMIS".
  References to the platform, such as "Powered by OpenLMIS", keep that name.
- Appearance uses `src/lib/appearance.ts`, never next-themes. Store user choice under `theme`;
  without a choice use the admin default. Read through `useResolvedAppearance()`.
- Settings tabs save with `useConfigurationSave`
  (`src/features/system-settings/hooks/use-configuration-save.ts`), retaining the draft's
  starting version. Refetches under edits cause conflicts instead of silent overwrites;
  preserve server-stored portions of multi-step saves.
- Read flags through `useFlag(key)` or `getFlag(key)` outside React. Precedence:
  administrator, deployment `config.json`, code default. `getDeploymentFlags()` has no
  `import.meta.env` fallback; dev gets defaults/admin values unless config supplies flags.
- `deploymentOnly` flags ignore administrator values and use deployment `config.json` or the
  code default. `CATCHMENT_POPULATION_CALC_AUTO` defaults off and must match the referencedata backend.

To add a flag, add its type/default/message keys to `FEATURE_FLAGS` (`src/lib/feature-flags.ts`)
and every locale; add its template entry in `docker/config.json.template`, export and
`envsubst` name in `docker/entrypoint.sh`, and variable in `docker-compose.yml`.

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
  [deployment guide](docs/deployment/deployment.md) for evidence and SSO requirements.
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

## Environment Variables

See `.env.example` and [README.md](README.md#environment-variables).

- Keep `VITE_API_BASE_URL` root-absolute (`/api`), shared with legacy outside the app prefix.
- `VITE_BASE_PATH` is compiled at build time; follow the base-path rules above.
- Per-environment settings use `src/lib/runtime-config.ts`, reading `config.json` written
  at container startup so one image works everywhere. OAuth credentials, default Issue and Receive
  reasons and both kit unpack reason ids fall back to `import.meta.env` for dev; feature flags
  deliberately do not.
  Never rely on build-time `import.meta.env` for deployment-varying runtime settings.

## Skills

Skills live in `.agents/` and `.claude/`; `skills-lock.json` pins external skills.
Read the applicable skill before using it.

| Skill | Use for |
|---|---|
| `plan-implementation` | Research legacy/ticket and write `plans/<KEY>.md` before code |
| `review-pr` | Parallel correctness, simplification, conventions, React/shadcn and legacy review; fix verified findings |
| `ticket-review` | Verify shipped acceptance criteria, comment and mark Done; never Epics |
| `new-ui-rollout` | Add, update or remove the UI on a server without downtime; prepare deployment PRs |
| `sync-translations` | Sync all catalogs after `en.json` changes |
| `test-audit` | Audit test value, redundancy and feedback cost |
| `shadcn` | Add, debug, style and compose shadcn components |
| `frontend-design` | Design and build new UI |
| `vercel-composition-patterns` | Compound components, render props and providers |
| `vercel-react-best-practices` | React performance review/refactors |
| `skill-creator` | Create or improve skills |

## Offline

- Batch approval stores owner-scoped sessionStorage approval markers on insecure origins: ids and attempt metadata only, never quantities.

See [FM-165](plans/FM-165.md) for scope, UI decisions, timing and rollout limits.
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

### Browser tests

- Specs use `tests/offline/browser-fixtures.ts`, including persistentContext for selected engine,
  channel and base URL. Temporary profiles belong under os.tmpdir() and are removed afterward.
- Abort failed fixture handlers; keep the guarded preview's independent API denial. Stock POSTs
  must always be stubbed or blocked. Keep URLs relative to baseURL.
- Run pnpm test:offline for Chromium and pnpm test:offline:browsers for installed engines.
  Missing engines and known interception gaps are coverage limits, not passing checks.
  Reproduction recipes belong in the plan. Unit tests cover the no-Web-Locks fallback.

### Requisition Performance And Device Status

- Batch routes render retrieved rows while membership verifies. Rows picked on the approval list
  or its recent matching cache verify list openings immediately. Opening membership reads only
  use background transport and govern offline capture for these openings; approveAll reports rows no longer approvable.
  Direct links verify before approval. Ignore opening results superseded by Sync, preserve record
  identity when availability is unchanged, and discard route cache on exit to preserve warm typing.
- Recent batch retrieveAll results stay fresh for 60 seconds; mutations invalidate them. Never
  remount the active grid through a background refresh on warm opening.
- Batch Sync uses the saveAll response and retains failed rows and reasons. Refresh membership
  afterwards without delaying success feedback. Remove confirmed approvals from every cached
  approval list before returning, then invalidate. Single Approve refreshes its baseline through GET after PUT, in parallel with Approve.
  Never adopt the PUT response ETag: the backend can return its pre-save version.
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
