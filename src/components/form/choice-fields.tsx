import { type ReactNode, useMemo, useRef, useState } from 'react';
import {
  FieldAbout,
  FieldFrame,
  type FieldFrameProps,
  type FieldProps,
  HiddenFromView,
  RowExtras,
  useFieldErrors,
} from '@/components/form/field-frame';
import { useFieldContext } from '@/components/form/form-context';
import { SettingsRowFrame } from '@/components/form/settings-list';
import { addTag, type TagRefusal, tagSuggestions } from '@/components/form/tags';
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  ComboboxVirtualList,
  useComboboxAnchor,
  useComboboxFilter,
} from '@/components/ui/combobox';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from '@/components/ui/field';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';

type ChoiceCardProps = {
  /** The control's id, so a click anywhere on the card reaches it. */
  htmlFor?: string;
  label: ReactNode;
  /** Text goes in a description line; any other node, such as a skeleton, is placed as it is. */
  description?: ReactNode;
  disabled?: boolean;
  /** The switch or radio, or a placeholder while loading. */
  children: ReactNode;
  media?: ReactNode;
};

/** The card around one choice: label and description at the start, the control at the end. */
export function ChoiceCard({
  htmlFor,
  label,
  description,
  disabled,
  children,
  media,
}: ChoiceCardProps) {
  return (
    <FieldLabel htmlFor={htmlFor}>
      <Field data-disabled={disabled} orientation="horizontal">
        {media}
        <FieldContent>
          <FieldTitle>{label}</FieldTitle>
          {typeof description === 'string' ? (
            <FieldDescription>{description}</FieldDescription>
          ) : (
            description
          )}
        </FieldContent>
        {children}
      </Field>
    </FieldLabel>
  );
}

/** A small option: its media across the top, the label and the control below. */
function ChoiceTile({
  htmlFor,
  label,
  disabled,
  children,
  media,
}: Omit<ChoiceCardProps, 'description'>) {
  return (
    <FieldLabel htmlFor={htmlFor}>
      <Field data-disabled={disabled}>
        {media}
        <div className="flex items-center justify-between gap-2">
          <FieldTitle>{label}</FieldTitle>
          {children}
        </div>
      </Field>
    </FieldLabel>
  );
}

type SwitchFieldProps = Omit<FieldProps, 'required' | 'label'> &
  Pick<FieldFrameProps, 'action'> & { label: string };

/** A yes/no setting: label and info button at the start, the switch at the end, or the switch alone in a cell. */
export function SwitchField({ label, description, disabled, layout, action }: SwitchFieldProps) {
  const field = useFieldContext<boolean>();
  const { descriptionId, badgeId, describedBy } = useFieldErrors(description);
  const control = (
    <Switch
      aria-describedby={layout === 'inline' ? undefined : describedBy}
      checked={field.state.value}
      disabled={disabled}
      id={field.name}
      name={field.name}
      onBlur={field.handleBlur}
      onCheckedChange={(checked) => field.handleChange(checked)}
    />
  );

  if (layout === 'row') {
    return (
      <Field data-disabled={disabled}>
        <SettingsRowFrame
          badge={<RowExtras action={action} badgeId={badgeId} />}
          description={
            description && <FieldDescription id={descriptionId}>{description}</FieldDescription>
          }
          label={
            <FieldLabel htmlFor={field.name} weight="normal">
              {label}
            </FieldLabel>
          }
        >
          {control}
        </SettingsRowFrame>
      </Field>
    );
  }
  if (layout === 'inline') {
    return (
      <Field data-disabled={disabled} orientation="horizontal">
        <HiddenFromView>
          <label htmlFor={field.name}>{label}</label>
        </HiddenFromView>
        {control}
      </Field>
    );
  }
  return (
    <Field data-disabled={disabled} orientation="horizontal">
      <div className="flex min-h-8 min-w-0 flex-1 items-center gap-1">
        <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
        {description && (
          <>
            <FieldAbout description={description} label={label} />
            <span className="sr-only" id={descriptionId}>
              {description}
            </span>
          </>
        )}
      </div>
      {control}
    </Field>
  );
}

export type RadioGroupFieldOption = {
  value: string;
  label: ReactNode;
  description?: ReactNode;
  media?: ReactNode;
  disabled?: boolean;
};

type RadioGroupFieldProps = {
  /** Names the group; shown above the options. */
  label: ReactNode;
  options: readonly RadioGroupFieldOption[];
  disabled?: boolean;
  /** `row` puts the cards side by side once there is room. */
  columns?: 'row';
  /** `tile` puts the media above the label, in a grid of small options such as colours; `segmented` is a compact row of a few short options. */
  variant?: 'card' | 'tile' | 'segmented';
  size?: 'default' | 'lg';
};

/** One choice from a few, each drawn as a card, or as a small tile. */
export function RadioGroupField({
  label,
  options,
  disabled,
  columns,
  variant = 'card',
  size = 'default',
}: RadioGroupFieldProps) {
  const field = useFieldContext<string>();

  if (variant === 'segmented') {
    return (
      <Field data-disabled={disabled} spacing="tight">
        <span className="font-medium text-sm leading-snug" id={`${field.name}-legend`}>
          {label}
        </span>
        <RadioGroup
          aria-labelledby={`${field.name}-legend`}
          disabled={disabled}
          name={field.name}
          onBlur={field.handleBlur}
          onValueChange={(value) => field.handleChange(String(value))}
          size={size}
          value={field.state.value}
          variant="segmented"
        >
          {options.map((option) => (
            <RadioGroupItem
              disabled={option.disabled}
              key={option.value}
              value={option.value}
              variant="segmented"
            >
              {option.label}
            </RadioGroupItem>
          ))}
        </RadioGroup>
      </Field>
    );
  }

  return (
    <FieldSet>
      <FieldLegend id={`${field.name}-legend`} variant="label">
        {label}
      </FieldLegend>
      <RadioGroup
        aria-labelledby={`${field.name}-legend`}
        columns={variant === 'tile' ? 'tiles' : columns}
        disabled={disabled}
        name={field.name}
        onBlur={field.handleBlur}
        onValueChange={(value) => field.handleChange(String(value))}
        value={field.state.value}
      >
        {options.map((option) => {
          const id = `${field.name}-${option.value}`;
          if (variant === 'tile') {
            return (
              <ChoiceTile
                disabled={disabled || option.disabled}
                htmlFor={id}
                key={option.value}
                label={option.label}
                media={option.media}
              >
                <RadioGroupItem disabled={option.disabled} id={id} value={option.value} />
              </ChoiceTile>
            );
          }
          return (
            <ChoiceCard
              description={option.description}
              disabled={disabled || option.disabled}
              htmlFor={id}
              key={option.value}
              label={option.label}
              media={option.media}
            >
              <RadioGroupItem disabled={option.disabled} id={id} value={option.value} />
            </ChoiceCard>
          );
        })}
      </RadioGroup>
    </FieldSet>
  );
}

export type SelectFieldItem = {
  value: string;
  label: string;
  disabled?: boolean;
};

type SelectFieldProps = FieldProps &
  Pick<FieldFrameProps, 'action' | 'hideErrors'> & {
    errorDescriptionId?: string;
    placeholder?: string;
    items: readonly SelectFieldItem[];
    size?: 'sm' | 'default' | 'lg';
    wrap?: 'nowrap' | 'wrap' | 'two-lines';
  };

/** One of a short, fixed list; the field's value is the item's `value`. */
export function SelectField({
  label,
  description,
  errorDescriptionId,
  required,
  disabled,
  layout,
  hideErrors,
  items,
  action,
  size,
  placeholder,
  wrap,
}: SelectFieldProps) {
  const field = useFieldContext<string>();
  const state = useFieldErrors(description, undefined, undefined, [], errorDescriptionId);
  const { isInvalid, describedBy: ariaDescribedBy } = state;

  return (
    <FieldFrame
      action={action}
      description={description}
      disabled={disabled}
      label={label}
      layout={layout}
      hideErrors={hideErrors}
      required={required}
      state={state}
    >
      <Select
        disabled={disabled}
        items={items}
        onValueChange={(value) => value !== null && field.handleChange(value)}
        value={
          field.state.value === '' && !items.some((item) => item.value === '')
            ? null
            : field.state.value
        }
      >
        <SelectTrigger
          aria-describedby={ariaDescribedBy}
          aria-invalid={isInvalid}
          aria-required={required}
          id={field.name}
          onBlur={field.handleBlur}
          size={size}
          wrap={wrap}
          width="full"
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          {items.map((item) => (
            <SelectItem disabled={item.disabled} key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FieldFrame>
  );
}

export type ComboboxFieldItem = {
  disabled?: boolean;
  value: string;
  label: string;
  description?: string;
};

type ComboboxFieldProps = FieldProps &
  Pick<FieldFrameProps, 'labelAction'> & {
    loading?: boolean;
    invalid?: boolean;
    describedBy?: string;
    items: readonly ComboboxFieldItem[];
    placeholder?: string;
    emptyMessage: ReactNode;
    /** Names the button that empties the field, for screen readers. */
    clearLabel: string;
    /** Most matches rendered at once, so a list of thousands stays quick to type into. */
    limit?: number;
    virtualized?: boolean;
    size?: 'default' | 'lg';
  };

/** Picks one item by typing to filter; the field's value is the item's `value`, or null for none. */
export function ComboboxField({
  label,
  loading = false,
  labelAction,
  layout,
  description,
  required,
  disabled,
  items,
  placeholder,
  emptyMessage,
  clearLabel,
  invalid,
  describedBy,
  virtualized = false,
  limit = 50,
  size = 'default',
}: ComboboxFieldProps) {
  const virtual = virtualized && items.length > 50;
  const field = useFieldContext<string | null>();
  const { contains } = useComboboxFilter();
  const state = useFieldErrors(description);
  const { isInvalid, describedBy: ariaDescribedBy } = state;
  const selected = useMemo(
    () => items.find((item) => item.value === field.state.value) ?? null,
    [items, field.state.value],
  );

  return (
    <FieldFrame
      labelAction={labelAction}
      description={description}
      disabled={disabled}
      label={label}
      layout={layout}
      required={required}
      state={state}
    >
      <Combobox
        disabled={disabled}
        isItemEqualToValue={(item, value) => item.value === value.value}
        itemToStringLabel={(item) => item.label}
        items={items}
        limit={virtualized ? -1 : limit}
        virtualized={virtual}
        filter={
          virtualized
            ? (item, query) =>
                contains(item.label, query) || contains(item.description ?? '', query)
            : undefined
        }
        onValueChange={(item, details) => {
          // Base UI clears the field on Escape once the list is closed; let Escape close the dialog instead.
          if (details.reason === 'escape-key' && !item) return details.allowPropagation();
          field.handleChange(item?.value ?? null);
        }}
        value={selected}
      >
        <ComboboxInput
          loading={loading}
          aria-describedby={[ariaDescribedBy, describedBy].filter(Boolean).join(' ') || undefined}
          aria-invalid={isInvalid || invalid}
          aria-required={required}
          clearLabel={clearLabel}
          disabled={disabled}
          id={field.name}
          onBlur={field.handleBlur}
          placeholder={placeholder}
          showClear={selected !== null && !disabled}
          size={size}
          width="full"
        />
        <ComboboxContent>
          <ComboboxEmpty>{emptyMessage}</ComboboxEmpty>
          {virtual ? (
            <ComboboxVirtualList<ComboboxFieldItem>
              itemKey={(item) => item.value}
              itemDisabled={(item) => item.disabled}
            >
              {(item) => <ComboboxOptionText item={item} />}
            </ComboboxVirtualList>
          ) : (
            <ComboboxList>
              {(item: ComboboxFieldItem) => (
                <ComboboxItem disabled={item.disabled} key={item.value} value={item}>
                  <ComboboxOptionText item={item} />
                </ComboboxItem>
              )}
            </ComboboxList>
          )}
        </ComboboxContent>
      </Combobox>
    </FieldFrame>
  );
}

function ComboboxOptionText({ item }: { item: ComboboxFieldItem }) {
  return (
    <>
      <span className="min-w-0 whitespace-normal break-words" dir="auto">
        {item.label}
      </span>
      {item.description && (
        <span className="ms-auto shrink-0 text-muted-foreground text-xs">{item.description}</span>
      )}
    </>
  );
}

type MultiComboboxFieldProps = FieldProps & {
  items: readonly ComboboxFieldItem[];
  placeholder?: string;
  emptyMessage: ReactNode;
  addLabel?: (label: string) => string;
  loading?: boolean;
  searchOnly?: boolean;
  removeLabel: (label: string) => string;
  size?: 'default' | 'lg';
};

export function MultiComboboxField({
  addLabel,
  label,
  loading,
  searchOnly = false,
  layout,
  description,
  required,
  disabled,
  items,
  placeholder,
  emptyMessage,
  removeLabel,
  size,
}: MultiComboboxFieldProps) {
  const field = useFieldContext<string[]>();
  const state = useFieldErrors(description);
  const { isInvalid, describedBy: ariaDescribedBy } = state;
  const anchor = useComboboxAnchor();
  const [query, setQuery] = useState('');
  const { contains } = useComboboxFilter();
  const selected = useMemo(() => {
    const chosen = new Set(field.state.value);
    if (!searchOnly) return items.filter((item) => chosen.has(item.value));
    const itemByValue = new Map(items.map((item) => [item.value, item]));
    return field.state.value
      .map((value) => itemByValue.get(value))
      .filter((item) => item !== undefined);
  }, [items, field.state.value, searchOnly]);
  const search = query.trim();
  const filteredItems = searchOnly
    ? items.filter((item) => search && contains(item.label, search) && !selected.includes(item))
    : undefined;

  return (
    <FieldFrame
      description={description}
      disabled={disabled}
      label={label}
      layout={layout}
      required={required}
      state={state}
    >
      <Combobox
        disabled={disabled}
        isItemEqualToValue={(item, value) => item.value === value.value}
        itemToStringLabel={(item) => item.label}
        items={items}
        filteredItems={filteredItems}
        multiple
        onInputValueChange={searchOnly ? setQuery : undefined}
        openOnInputClick={!searchOnly}
        onValueChange={(chosen, details) => {
          if (details.reason === 'escape-key' && chosen.length === 0)
            return details.allowPropagation();
          field.handleChange(chosen.map((item) => item.value));
        }}
        value={selected}
      >
        <ComboboxChips ref={anchor} size={size}>
          <ComboboxValue>
            {(values: ComboboxFieldItem[]) => (
              <>
                {values.map((item) => (
                  <ComboboxChip key={item.value} removeLabel={removeLabel(item.label)}>
                    <span dir="auto">{item.label}</span>
                  </ComboboxChip>
                ))}
                <ComboboxChipsInput
                  aria-describedby={ariaDescribedBy}
                  aria-invalid={isInvalid}
                  aria-required={required}
                  disabled={disabled}
                  id={field.name}
                  onBlur={field.handleBlur}
                  placeholder={values.length === 0 ? placeholder : undefined}
                />
                {loading && <Spinner aria-hidden="true" />}
              </>
            )}
          </ComboboxValue>
        </ComboboxChips>
        <ComboboxContent anchor={anchor}>
          {(!searchOnly || search) && <ComboboxEmpty>{emptyMessage}</ComboboxEmpty>}
          <ComboboxList>
            {(item: ComboboxFieldItem) => (
              <ComboboxItem
                aria-label={addLabel?.(item.label)}
                disabled={item.disabled}
                key={item.value}
                value={item}
              >
                <span dir="auto">{item.label}</span>
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </FieldFrame>
  );
}

type TagsFieldProps = FieldProps & {
  suggestions: readonly string[];
  placeholder?: string;
  minLength?: number;
  maxLength?: number;
  removeLabel: (tag: string) => string;
  refusedMessage: (reason: TagRefusal) => string;
};

const isTagSeparator = (key: string) => key === ',' || key === '،';

/** Enter, Tab or leaving the box takes the highlighted suggestion or the typed text; a comma, the typed text. */
export function TagsField({
  label,
  layout,
  description,
  required,
  disabled,
  suggestions,
  placeholder,
  minLength,
  maxLength,
  removeLabel,
  refusedMessage,
}: TagsFieldProps) {
  const field = useFieldContext<string[]>();
  const refusedId = `${field.name}-refused`;
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [refusal, setRefusal] = useState<TagRefusal>();
  const highlighted = useRef<string | undefined>(undefined);
  const state = useFieldErrors(description, refusal ? refusedId : undefined);
  const { isInvalid, describedBy: ariaDescribedBy } = state;
  const anchor = useComboboxAnchor();
  const tags = field.state.value;
  const items = useMemo(() => tagSuggestions(suggestions, tags, text), [suggestions, tags, text]);
  const listOpen = open && items.length > 0;
  const suggested = () =>
    listOpen && highlighted.current && items.includes(highlighted.current)
      ? highlighted.current
      : undefined;

  const add = (next: string) => {
    const result = addTag(tags, next, { min: minLength, max: maxLength });
    if (!result) return;
    if ('refused' in result) {
      setRefusal(result.refused);
      return;
    }
    field.handleChange(result.tags);
    setText('');
  };

  return (
    <FieldFrame
      description={description}
      disabled={disabled}
      label={label}
      layout={layout}
      required={required}
      state={state}
    >
      <Combobox
        autoHighlight
        disabled={disabled}
        filter={null}
        inputValue={text}
        items={items}
        multiple
        onInputValueChange={(value, details) => {
          // Base UI empties the box on Enter and on closing; refused text stays, as in legacy.
          if (details.reason === 'input-clear') return;
          setText(value);
          setRefusal(undefined);
        }}
        onItemHighlighted={(item) => {
          highlighted.current = item;
        }}
        onOpenChange={setOpen}
        onValueChange={(next) => {
          field.handleChange(next);
          setText('');
          setRefusal(undefined);
        }}
        open={listOpen}
        value={tags}
      >
        <ComboboxChips ref={anchor}>
          <ComboboxValue>
            {(values: string[]) => (
              <>
                {values.map((tag) => (
                  <ComboboxChip key={tag} removeLabel={removeLabel(tag)}>
                    <span className="truncate" dir="auto" title={tag}>
                      {tag}
                    </span>
                  </ComboboxChip>
                ))}
                <ComboboxChipsInput
                  aria-describedby={ariaDescribedBy}
                  aria-invalid={isInvalid || refusal !== undefined}
                  aria-required={required}
                  disabled={disabled}
                  id={field.name}
                  onBlur={(event) => {
                    // A click on a suggestion moves focus into the list, and picks it there.
                    const clicked = event.relatedTarget?.closest('[data-slot="combobox-content"]');
                    if (!clicked) add(suggested() ?? text);
                    field.handleBlur();
                  }}
                  onKeyDown={(event) => {
                    const separator = isTagSeparator(event.key);
                    if (!separator && (event.key !== 'Enter' || suggested() || !text.trim()))
                      return;
                    event.preventDefault();
                    add(text);
                  }}
                  placeholder={values.length === 0 ? placeholder : undefined}
                />
              </>
            )}
          </ComboboxValue>
        </ComboboxChips>
        <ComboboxContent anchor={anchor}>
          <ComboboxList>
            {(item: string) => (
              <ComboboxItem key={item} value={item}>
                <span dir="auto">{item}</span>
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {refusal && <FieldError errors={[{ message: refusedMessage(refusal) }]} id={refusedId} />}
    </FieldFrame>
  );
}
