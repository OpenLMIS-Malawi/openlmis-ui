# Routing and data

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
Default to deferred loading. In the [Users list](../../src/routes/(protected)/_protected.administration.users.tsx),
the loader prefetches while the workspace and toolbar render. Put `QueryBoundary` around
the data-dependent subtree with its skeleton and error state.

Block only for a permission check or when the route cannot render before a result. Return
or await `ensureQueryData` when a blocking read is required and give the route a
`pendingComponent`. The [Edit Requisition Template route](../../src/routes/(protected)/_protected.administration.requisition-templates_.$id.tsx)
needs the saved record and its [opening rights](auth-and-session.md#rights-and-dashboards).

- Never await `prefetchQuery`; it would block navigation. Use it for fire-and-forget work
  because it handles rejected requests internally; unawaited `ensureQueryData` does not.
- Put `QueryBoundary` (`src/components/app-shell/query-boundary.tsx`) above suspended subtrees.
  It combines `Suspense`, `CatchBoundary` and query reset. `useSuspenseQuery` throws errors;
  without this boundary they replace the whole page through the route's `errorComponent`.

### Feature-based modules

Features live in `src/features/<name>/`. Use the layers the feature needs.

| Optional layer | Responsibility |
|---|---|
| `api/api.ts` | HTTP calls through `src/integrations/axios.ts` |
| `api/queries.ts` | Query functions, keys and freshness |
| `components/` | Feature presentation and interaction |
| `hooks/` | React or query lifecycle owned by the feature |
| `lib/` | Feature policies, pure transformations and types in `lib/types.ts` |
| `store/` | Feature-owned session state, as in Auth |

Features own their components, datasets, endpoint readers and policies. Stock event
editors share components and policies within `src/features/stock-events/`. Shared types,
utilities, constants, config and query keys belong in `src/lib/`. Put shared lookup
implementations in Reference Data.

Features may import only Reference Data from other features. Reference Data imports no
other feature. Routes may import any feature. Compose them in `src/routes/`, pass data
as props and register device providers there. Keep API clients and framework singletons
in `src/integrations/`.

See [Requisitions](requisitions.md#reference-cache-and-readiness) for its preload contract.

- Cancel Home queries on navigation start; visible dashboard reads use normal foreground handling.

### Integrations

`src/integrations/` owns Axios, TanStack Query/Router and i18next singletons. Dev requests to
`/api` and `/localeSettings` use the Vite proxy (`localhost:8080` unless configured).

Resolve write and action failure text with `apiErrorText` and omit the alert or toast when it
returns `null`. Call `reportApiError` at the failure boundary, outside render, and map field
refusals with `fieldErrorFor`.
