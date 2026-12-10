# Forms and dialogs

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
