# Generated UI and registry components

See [Internationalization and RTL](i18n-and-rtl.md#right-to-left-support-rtl) for the RTL exceptions.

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

### UI components

Generate shadcn components in `src/components/ui/` with
`pnpm dlx shadcn@latest add <component>`. Check RTL exceptions and customizations above.
`cn` comes from the `cn` package, re-exported by `src/lib/utils.ts`.
Put other shared components in the folder that fits (`app-shell/`, `workspace/`, `display/`,
`pickers/`, `auth/`, `i18n/`, `shared/`, `data-table/`, `form/`, `form-dialog/`,
`valid-assignments/`), never at the `src/components/` root. A component one feature uses lives
in that feature. Test helpers live in `src/test-utils/`.

## Modal visibility and registry restoration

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

Dialog, AlertDialog, Popover, Select, Combobox, DropdownMenu and Sheet use the app
`@/components/shared/page-visibility` gate, whose context defaults to false. Dialog and
AlertDialog also use `@/components/shared/topmost-modal`. These app adapters are allowed
within the primitives and inherited by data-table, form and form-dialog. Strip both app
imports when restoring the primitives to the registry. Preserve the behavior specified
in the customization table when regenerating them in the app.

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
- Shared modal primitives follow [the registry restoration rules](#modal-visibility-and-registry-restoration).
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
