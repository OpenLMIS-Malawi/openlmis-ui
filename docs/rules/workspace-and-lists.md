# Workspace and lists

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

## Charts

Use Recharts through `ChartContainer` and theme ramp `--chart-1`..`--chart-5`,
one hue light-to-dark, checked for even steps/contrast in both modes. Use the ramp in order
for ordered data. Status uses `success`, `warning`, `destructive` plus icon and label;
never color alone. `--offline`/`--offline-foreground` in globals.css define the lavender/purple
light/dark status pair; expose them through Tailwind and Alert variant="offline". This is a fixed
status palette, like info/warning/success, outside preset brand/chart tokens. Screen-specific
notice presentation belongs in [FM-165](../../plans/FM-165.md).
