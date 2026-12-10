# Reference data

See [Routing and data](routing-and-data.md) for shared queries and feature ownership.

`src/features/reference-data/` contains lookups for facilities, facility types, programs,
supervisory nodes, processing schedules, roles, products, stock organizations and reasons,
plus the zone filter (`toZoneOption`) and program filter (`toProgramFilter`) helpers in its
`lib/`. It imports no other feature. Keep management screens in their own features. When
their list uses a lookup's endpoint, reuse that query and widen its type, as Roles and
Reasons do.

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
