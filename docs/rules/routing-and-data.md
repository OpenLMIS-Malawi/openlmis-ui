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

- Sign-in requisition preloads use normal foreground request handling, gated by the download's
  requisition rights or supervision eligibility. Failed reads never abort sibling page lookups.
  Warm only user, roles, minimal facilities, programs and user programs at sign-in. Leave node/group
  reads to their page or the gated download. Warm route chunks at idle without running loaders.
- Cancel Home queries on navigation start; visible dashboard reads use normal foreground handling.

### Integrations

`src/integrations/` owns Axios, TanStack Query/Router and i18next singletons. Dev requests to
`/api` and `/localeSettings` use the Vite proxy (`localhost:8080` unless configured).

Resolve write and action failure text with `apiErrorText` and omit the alert or toast when it
returns `null`. Call `reportApiError` at the failure boundary, outside render, and map field
refusals with `fieldErrorFor`.
