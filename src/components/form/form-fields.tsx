import { useStore } from '@tanstack/react-form';
import {
  CalendarIcon,
  EyeIcon,
  EyeOffIcon,
  FileIcon,
  InfoIcon,
  PaperclipIcon,
  Trash2Icon,
  TriangleAlertIcon,
  UploadIcon,
  XIcon,
} from 'lucide-react';
import {
  type ComponentProps,
  createContext,
  type FocusEvent,
  Fragment,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  advanceDateText,
  type DateValueMode,
  FIRST_DATE_YEAR,
  formatDateText,
  lastDateYear,
  parseDateText,
  parseDateValue,
  parseEditableDate,
  toDateValue,
  unparsedDateValue,
} from '@/components/form/date-value';
import { useFieldContext } from '@/components/form/form-context';
import {
  useAboutLabel,
  useDateFormat,
  useDateMessages,
  useFormatError,
  useRequiredLabel,
} from '@/components/form/form-messages';
import { type QuantityValue, updateQuantityValue } from '@/components/form/quantity-value';
import { SettingsRowFrame } from '@/components/form/settings-list';
import { addTag, type TagRefusal, tagSuggestions } from '@/components/form/tags';
import { Button } from '@/components/ui/button';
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
import { useDirection } from '@/components/ui/direction';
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
import { Input } from '@/components/ui/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group';
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover';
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
import { Textarea } from '@/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/** `row` for a `SettingsList` row; `inline` keeps the label for screen readers only, e.g. in a table. */
type FieldLayout = 'stacked' | 'row' | 'inline';

type FieldProps = {
  label: ReactNode;
  description?: ReactNode;
  required?: boolean;
  disabled?: boolean;
  layout?: FieldLayout;
  hideErrors?: boolean;
};

type FieldFrameProps = FieldProps & {
  hideErrors?: boolean;
  /** Beside the label in a row, such as a status badge. */
  badge?: ReactNode;
  /** After the badge in a row, or at the end of a stacked label's line, such as a Reset or a link. */
  action?: ReactNode;
  /** Immediately beside a stacked label, outside its label element. */
  labelAction?: ReactNode;
  state: ReturnType<typeof useFieldErrors>;
  /** `end` lines a row's error up with a value set at the end, such as an image preview. */
  errorAlign?: 'end';
  /** The control, which takes the field's name as its id. */
  children: ReactNode;
};

/** The field's errors as display text, whether there are any, and what the control is described by. */
function useFieldErrors(
  description?: ReactNode,
  extraDescribedBy?: string,
  badge?: ReactNode,
  nestedErrors: readonly unknown[] = [],
  errorDescriptionId?: string,
) {
  const field = useFieldContext<unknown>();
  const formatError = useFormatError();
  const errors = [...field.state.meta.errors, ...nestedErrors].map((error: unknown) => ({
    message:
      typeof error === 'string'
        ? formatError(error)
        : error && typeof error === 'object' && 'message' in error
          ? formatError(String(error.message))
          : undefined,
  }));
  const isInvalid = errors.length > 0 || Boolean(errorDescriptionId);
  const descriptionId = `${field.name}-description`;
  const errorId = `${field.name}-error`;
  const badgeId = `${field.name}-badge`;
  // Read out with the control, so a screen reader hears the hint and, after a submit, the error.
  const describedBy =
    [
      badge ? badgeId : '',
      description ? descriptionId : '',
      extraDescribedBy ?? '',
      isInvalid ? (errorDescriptionId ?? errorId) : '',
    ]
      .filter(Boolean)
      .join(' ') || undefined;
  return {
    errors,
    isInvalid,
    descriptionId,
    errorId,
    badgeId,
    describedBy,
    externalError: Boolean(errorDescriptionId),
  };
}

/** A label's text with the required mark, for any label, including a skeleton's. */
export function FieldLabelText({ label, required }: Pick<FieldProps, 'label' | 'required'>) {
  return (
    <span>
      {label}
      {required && (
        <span aria-hidden="true" className="ms-0.5 text-destructive">
          *
        </span>
      )}
    </span>
  );
}

/** For screen readers only; not a direct `Field` child, whose `sr-only` rule would size it to its text. */
export function HiddenFromView({ children }: { children: ReactNode }) {
  return (
    <div className="contents">
      <div className="sr-only">{children}</div>
    </div>
  );
}

function RowExtras({
  badge,
  badgeId,
  action,
}: Pick<FieldFrameProps, 'badge' | 'action'> & { badgeId: string }) {
  return (
    <>
      {badge && <span id={badgeId}>{badge}</span>}
      {action}
    </>
  );
}

const FieldPopupContext = createContext<((open: boolean) => void) | null>(null);

/** Label, control, description and error, laid out as the field's `layout` asks. */
function FieldFrame({
  layout = 'stacked',
  hideErrors,
  label,
  badge,
  action,
  labelAction,
  description,
  required,
  disabled,
  state: { errors, isInvalid, descriptionId, errorId, badgeId, externalError },
  errorAlign,
  children,
}: FieldFrameProps) {
  const field = useFieldContext<unknown>();
  const [errorOpen, setErrorOpen] = useState(false);
  const [popupOpen, setPopupOpen] = useState(false);
  const labelText = <FieldLabelText label={label} required={required} />;
  const descriptionNode = description && (
    <FieldDescription id={descriptionId}>{description}</FieldDescription>
  );
  const details = (
    <>
      {layout === 'inline' ? <HiddenFromView>{descriptionNode}</HiddenFromView> : descriptionNode}
      {isInvalid &&
        !externalError &&
        (hideErrors ? (
          <HiddenFromView>
            <FieldError errors={errors} id={errorId} />
          </HiddenFromView>
        ) : (
          <FieldError errors={errors} id={errorId} />
        ))}
    </>
  );

  const control =
    hideErrors && layout !== 'stacked' ? (
      <Tooltip
        disabled={!isInvalid || externalError}
        triggerId={`${field.name}-error-trigger`}
        open={!externalError && isInvalid && errorOpen && !popupOpen}
        onOpenChange={(open, { event, trigger }) => {
          if (!open || !(event?.target instanceof Node) || trigger?.contains(event.target))
            setErrorOpen(open);
        }}
      >
        <TooltipTrigger
          id={`${field.name}-error-trigger`}
          render={<div className="min-w-0" />}
          tabIndex={-1}
          onFocusCapture={(event) => {
            if (event.currentTarget.contains(event.target)) setErrorOpen(true);
          }}
          onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setErrorOpen(false);
          }}
        >
          <FieldPopupContext value={setPopupOpen}>{children}</FieldPopupContext>
        </TooltipTrigger>
        <TooltipContent id={`${field.name}-error-tooltip`} role="tooltip">
          {errors
            .map(({ message }) => message)
            .filter(Boolean)
            .join(' ')}
        </TooltipContent>
      </Tooltip>
    ) : (
      children
    );

  if (layout === 'row') {
    return (
      <Field data-disabled={disabled} data-invalid={isInvalid} spacing="tight">
        <SettingsRowFrame
          badge={<RowExtras action={action} badge={badge} badgeId={badgeId} />}
          description={descriptionNode}
          label={
            <FieldLabel htmlFor={field.name} id={`${field.name}-label`} weight="normal">
              {labelText}
            </FieldLabel>
          }
          value="control"
        >
          {control}
          {isInvalid &&
            !externalError &&
            (hideErrors ? (
              <HiddenFromView>
                <FieldError errors={errors} id={errorId} />
              </HiddenFromView>
            ) : (
              <div className={errorAlign === 'end' ? 'text-end' : undefined}>
                <FieldError errors={errors} id={errorId} />
              </div>
            ))}
        </SettingsRowFrame>
      </Field>
    );
  }
  if (layout === 'inline') {
    return (
      <Field data-disabled={disabled} data-invalid={isInvalid} spacing="tight" surface="background">
        <HiddenFromView>
          <label htmlFor={field.name} id={`${field.name}-label`}>
            {labelText}
          </label>
        </HiddenFromView>
        {control}
        {details}
      </Field>
    );
  }
  const stackedLabel = (
    <FieldLabel htmlFor={field.name} id={`${field.name}-label`}>
      {labelText}
    </FieldLabel>
  );
  const stackedHeading = labelAction ? (
    <div className="flex items-center gap-1">
      {stackedLabel}
      <div className="-my-1 flex">{labelAction}</div>
    </div>
  ) : (
    stackedLabel
  );
  return (
    <Field data-disabled={disabled} data-invalid={isInvalid} spacing="tight">
      {action ? (
        // Beside the label on screen, after the input in tab order, and wrapping when cramped.
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <div className="shrink-0">{stackedHeading}</div>
          <div className="order-last basis-full">{children}</div>
          <div className="ms-auto">{action}</div>
        </div>
      ) : (
        <>
          {stackedHeading}
          {children}
        </>
      )}
      {details}
    </Field>
  );
}

type TextFieldProps = FieldProps &
  Pick<FieldFrameProps, 'badge'> & {
    errorDescriptionId?: string;
    controlSize?: 'sm' | 'default' | 'lg';
    type?: 'text' | 'email' | 'tel' | 'time' | 'url';
    autoComplete?: string;
    placeholder?: string;
    maxLength?: number;
    /** `ltr` for codes and phone numbers; `auto` for free text that may be in another script. */
    dir?: 'ltr' | 'auto';
    inputMode?: 'numeric' | 'decimal';
  };

export function TextField({
  label,
  layout,
  hideErrors,
  badge,
  description,
  errorDescriptionId,
  required,
  disabled,
  type = 'text',
  autoComplete,
  placeholder,
  maxLength,
  dir,
  inputMode,
  controlSize,
}: TextFieldProps) {
  const field = useFieldContext<string>();
  const state = useFieldErrors(description, undefined, badge, [], errorDescriptionId);
  const { isInvalid, describedBy: ariaDescribedBy } = state;

  return (
    <FieldFrame
      badge={badge}
      description={description}
      disabled={disabled}
      label={label}
      layout={layout}
      hideErrors={hideErrors}
      required={required}
      state={state}
    >
      <Input
        aria-describedby={ariaDescribedBy}
        aria-invalid={isInvalid}
        aria-required={required}
        controlSize={controlSize}
        autoComplete={autoComplete}
        dir={dir}
        disabled={disabled}
        id={field.name}
        inputMode={inputMode}
        maxLength={maxLength}
        name={field.name}
        onBlur={field.handleBlur}
        onChange={(event) => field.handleChange(event.target.value)}
        placeholder={placeholder}
        type={type}
        value={field.state.value ?? ''}
      />
    </FieldFrame>
  );
}

export function NumberField(
  props: Pick<TextFieldProps, keyof FieldProps | 'errorDescriptionId' | 'controlSize'>,
) {
  return <TextField {...props} autoComplete="off" dir="ltr" inputMode="numeric" />;
}

type QuantityFieldProps = FieldProps & {
  unit: 'DOSES' | 'PACKS';
  netContent?: number | null;
  packsLabel: string;
  dosesLabel: string;
  sizing?: 'full' | 'minimum' | 'fill';
  notation?: 'brackets' | 'plus';
};

export function QuantityField({
  label,
  layout,
  description,
  required,
  disabled,
  unit,
  netContent,
  packsLabel,
  dosesLabel,
  hideErrors,
  sizing = 'full',
  notation = 'brackets',
}: QuantityFieldProps) {
  const field = useFieldContext<QuantityValue>();
  const dosesErrors = useStore(
    field.form.store,
    (state) => state.fieldMeta[`${field.name}.doses`]?.errors,
  );
  const packsErrors = useStore(
    field.form.store,
    (state) => state.fieldMeta[`${field.name}.packs`]?.errors,
  );
  const remainderErrors = useStore(
    field.form.store,
    (state) => state.fieldMeta[`${field.name}.remainder`]?.errors,
  );
  const state = useFieldErrors(
    description,
    undefined,
    undefined,
    [dosesErrors, packsErrors, remainderErrors].flat().filter(Boolean),
  );
  const labelId = `${field.name}-label`;
  const parts: (keyof QuantityValue)[] = unit === 'DOSES' ? ['doses'] : ['packs', 'remainder'];

  return (
    <FieldFrame
      description={description}
      disabled={disabled}
      label={label}
      layout={layout}
      hideErrors={hideErrors}
      required={required}
      state={state}
    >
      <div className="w-full">
        <div
          className={
            sizing === 'minimum'
              ? 'flex w-full min-w-0 contain-inline-size items-center gap-1'
              : 'flex min-w-0 items-center gap-1'
          }
          dir="ltr"
        >
          {parts.map((part, index) => {
            const partId = `${field.name}-${part}-label`;
            return (
              <Fragment key={part}>
                {unit === 'PACKS' && index === 1 && (
                  <span aria-hidden="true" className="shrink-0 whitespace-nowrap">
                    {notation === 'plus' ? '+' : '( +'}
                  </span>
                )}
                <div className={sizing === 'minimum' ? 'flex-auto' : 'min-w-0 flex-1'}>
                  {unit === 'PACKS' && (
                    <HiddenFromView>
                      <label
                        htmlFor={index === 0 ? field.name : `${field.name}-${part}`}
                        id={partId}
                      >
                        {part === 'packs' ? packsLabel : dosesLabel}
                      </label>
                    </HiddenFromView>
                  )}
                  <div>
                    <Input
                      sizing={
                        sizing === 'minimum'
                          ? 'minimum'
                          : sizing === 'fill'
                            ? 'full'
                            : 'full-minimum'
                      }
                      controlSize={layout === 'inline' ? 'sm' : 'default'}
                      aria-describedby={state.describedBy}
                      aria-invalid={state.isInvalid}
                      aria-labelledby={unit === 'PACKS' ? `${labelId} ${partId}` : labelId}
                      aria-required={required}
                      autoComplete="off"
                      dir="ltr"
                      disabled={disabled || (part === 'remainder' && netContent === 1)}
                      id={index === 0 ? field.name : `${field.name}-${part}`}
                      inputMode="numeric"
                      placeholder={part === 'packs' ? packsLabel : dosesLabel}
                      name={`${field.name}.${part}`}
                      onBlur={field.handleBlur}
                      onChange={(event) =>
                        field.handleChange(
                          updateQuantityValue(
                            field.state.value,
                            part,
                            event.target.value,
                            netContent,
                          ),
                        )
                      }
                      value={
                        part === 'remainder' && netContent === 1 ? '0' : field.state.value[part]
                      }
                    />
                  </div>
                </div>
              </Fragment>
            );
          })}
          {unit === 'PACKS' && notation === 'brackets' && (
            <span aria-hidden="true" className="shrink-0">
              )
            </span>
          )}
        </div>
      </div>
    </FieldFrame>
  );
}

export function DecimalField(props: FieldProps) {
  return <TextField {...props} autoComplete="off" dir="ltr" inputMode="decimal" />;
}

type TextareaFieldProps = FieldProps & {
  errorDescriptionId?: string;
  describedBy?: string;
  hideErrors?: boolean;
  maxLength?: number;
  placeholder?: string;
  dir?: 'auto';
};

export function TextareaField({
  label,
  layout,
  hideErrors,
  description,
  errorDescriptionId,
  required,
  disabled,
  placeholder,
  maxLength,
  dir,
  describedBy,
}: TextareaFieldProps) {
  const field = useFieldContext<string>();
  const state = useFieldErrors(description, undefined, undefined, [], errorDescriptionId);
  const { isInvalid, describedBy: ariaDescribedBy } = state;

  return (
    <FieldFrame
      description={description}
      disabled={disabled}
      label={label}
      layout={layout}
      hideErrors={hideErrors}
      required={required}
      state={state}
    >
      <Textarea
        maxLength={maxLength}
        rows={layout === 'inline' ? 1 : undefined}
        size={layout === 'inline' ? 'inline' : 'default'}
        dir={dir}
        aria-describedby={[ariaDescribedBy, describedBy].filter(Boolean).join(' ') || undefined}
        aria-invalid={isInvalid}
        aria-required={required}
        disabled={disabled}
        id={field.name}
        name={field.name}
        onBlur={field.handleBlur}
        onChange={(event) => field.handleChange(event.target.value)}
        placeholder={placeholder}
        value={field.state.value}
      />
    </FieldFrame>
  );
}

type PasswordFieldProps = FieldProps &
  Pick<FieldFrameProps, 'action'> & {
    autoComplete?: 'new-password' | 'current-password';
    placeholder?: string;
    /** Names the button that reveals the password, for screen readers. */
    showLabel: string;
    hideLabel: string;
    describedBy?: string;
  } & SharedVisibility;

/** Both or neither, for fields that show and hide together, such as a password and its confirmation. */
type SharedVisibility =
  | { visible?: never; onVisibleChange?: never }
  | { visible: boolean; onVisibleChange: (visible: boolean) => void };

export function PasswordField({
  label,
  layout,
  description,
  required,
  disabled,
  autoComplete = 'new-password',
  placeholder,
  showLabel,
  hideLabel,
  describedBy,
  visible: sharedVisible,
  onVisibleChange,
  action,
}: PasswordFieldProps) {
  const field = useFieldContext<string>();
  const state = useFieldErrors(description, describedBy);
  const { isInvalid, describedBy: ariaDescribedBy } = state;
  const [ownVisible, setOwnVisible] = useState(false);
  const visible = sharedVisible ?? ownVisible;

  return (
    <FieldFrame
      action={action}
      description={description}
      disabled={disabled}
      label={label}
      layout={layout}
      required={required}
      state={state}
    >
      <InputGroup>
        <InputGroupInput
          aria-describedby={ariaDescribedBy}
          aria-invalid={isInvalid}
          aria-required={required}
          autoComplete={autoComplete}
          disabled={disabled}
          id={field.name}
          name={field.name}
          onBlur={field.handleBlur}
          onChange={(event) => field.handleChange(event.target.value)}
          placeholder={placeholder}
          type={visible ? 'text' : 'password'}
          value={field.state.value}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            aria-label={visible ? hideLabel : showLabel}
            disabled={disabled}
            onClick={() => (onVisibleChange ?? setOwnVisible)(!visible)}
            size="icon-xs"
            type="button"
            variant="ghost"
          >
            {visible ? <EyeOffIcon /> : <EyeIcon />}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </FieldFrame>
  );
}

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

/** An info button that shows a field's description in a popover. */
export function FieldAbout({
  label,
  description,
  tone = 'info',
}: {
  label: string;
  description: ReactNode;
  tone?: 'info' | 'warning';
}) {
  const aboutLabel = useAboutLabel();
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            aria-label={aboutLabel(label)}
            size="icon-xs"
            type="button"
            variant={tone === 'warning' ? 'warning' : 'ghost'}
          />
        }
      >
        {tone === 'warning' ? <TriangleAlertIcon /> : <InfoIcon />}
      </PopoverTrigger>
      <PopoverContent align="start">
        <PopoverHeader>
          <PopoverTitle>{label}</PopoverTitle>
          <PopoverDescription>{description}</PopoverDescription>
        </PopoverHeader>
      </PopoverContent>
    </Popover>
  );
}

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

type IconActionProps = Omit<ComponentProps<typeof Button>, 'children' | 'size' | 'type'> & {
  label: string;
  icon: ReactNode;
};

/** An icon button named by `label`, which its tooltip shows too. */
function IconAction({ label, icon, ...props }: IconActionProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<Button aria-label={label} size="icon-xs" type="button" {...props} />}
      >
        {icon}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

type FileFieldProps = Omit<FieldProps, 'layout' | 'hideErrors'> & {
  accept: string;
  emptyLabel: string;
  removeLabel: string;
  fileSize?: string;
  describedBy?: string;
  size?: 'default' | 'lg';
};

export function FileField({
  label,
  description,
  required,
  disabled,
  accept,
  emptyLabel,
  removeLabel,
  fileSize,
  describedBy,
  size = 'default',
}: FileFieldProps) {
  const field = useFieldContext<File | undefined>();
  const input = useRef<HTMLInputElement>(null);
  const choose = useRef<HTMLButtonElement>(null);
  const requiredLabel = useRequiredLabel();
  const requiredId = `${field.name}-required`;
  const filenameId = `${field.name}-filename`;
  const state = useFieldErrors(
    description,
    [describedBy, required ? requiredId : ''].filter(Boolean).join(' '),
  );
  const file = field.state.value;

  return (
    <FieldFrame disabled={disabled} label={label} required={required} state={state}>
      <div className="flex min-w-0 flex-col gap-2">
        <Button
          align="start"
          aria-controls={`${field.name}-input`}
          aria-describedby={state.describedBy}
          aria-invalid={state.isInvalid}
          aria-labelledby={`${field.name}-label ${filenameId}`}
          disabled={disabled}
          id={field.name}
          onBlur={field.handleBlur}
          onClick={() => input.current?.click()}
          ref={choose}
          size={size}
          type="button"
          variant="outline"
          width="full"
        >
          <PaperclipIcon data-icon="inline-start" />
          <span className="min-w-0 flex-1 truncate text-start" dir="auto" id={filenameId}>
            {file?.name ?? emptyLabel}
          </span>
        </Button>
        {description && <FieldDescription id={state.descriptionId}>{description}</FieldDescription>}
        {file ? (
          <div className="flex min-w-0 items-center gap-3 rounded-lg border p-3">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted">
              <FileIcon className="size-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm" dir="auto">
                {file.name}
              </p>
              {fileSize && <p className="text-muted-foreground text-xs">{fileSize}</p>}
            </div>
            <IconAction
              disabled={disabled}
              icon={<Trash2Icon />}
              label={removeLabel}
              onClick={() => {
                field.setValue(undefined, { dontValidate: true });
                field.setMeta((previous) => ({
                  ...previous,
                  isTouched: false,
                  isBlurred: false,
                  isDirty: false,
                  errorMap: {},
                  errorSourceMap: {},
                }));
                if (input.current) input.current.value = '';
                choose.current?.focus();
              }}
              variant="destructive"
            />
          </div>
        ) : null}
        {required && (
          <span className="sr-only" id={requiredId}>
            {requiredLabel}
          </span>
        )}
        <input
          accept={accept}
          aria-labelledby={`${field.name}-label`}
          disabled={disabled}
          hidden
          id={`${field.name}-input`}
          name={field.name}
          onChange={(event) => {
            const selected = event.target.files?.[0];
            if (selected) field.handleChange(selected);
            event.target.value = '';
          }}
          ref={input}
          type="file"
        />
      </div>
    </FieldFrame>
  );
}

type ImageFieldProps = Omit<FieldProps, 'layout' | 'required'> & {
  accept: string;
  previewUrl: string;
  previewAlt: string;
  chooseLabel: string;
  removeLabel: string;
  canRemove: boolean;
};

export function ImageField({
  label,
  description,
  disabled,
  accept,
  previewUrl,
  previewAlt,
  chooseLabel,
  removeLabel,
  canRemove,
}: ImageFieldProps) {
  const field = useFieldContext<File | null | undefined>();
  const input = useRef<HTMLInputElement>(null);
  const choose = useRef<HTMLButtonElement>(null);
  const state = useFieldErrors(description);

  const actions = (
    <span className="flex items-center gap-1">
      <IconAction
        aria-describedby={state.describedBy}
        aria-invalid={state.isInvalid}
        disabled={disabled}
        icon={<UploadIcon />}
        label={chooseLabel}
        onClick={() => input.current?.click()}
        ref={choose}
        variant="outline"
      />
      {canRemove && (
        <IconAction
          disabled={disabled}
          icon={<Trash2Icon />}
          label={removeLabel}
          onClick={() => {
            field.handleChange(null);
            choose.current?.focus();
          }}
          variant="destructive"
        />
      )}
    </span>
  );

  return (
    <FieldFrame
      action={actions}
      description={description}
      disabled={disabled}
      errorAlign="end"
      label={label}
      layout="row"
      state={state}
    >
      <div className="flex justify-end">
        <img alt={previewAlt} className="h-10 max-w-32 object-contain" src={previewUrl} />
        <input
          accept={accept}
          aria-describedby={state.describedBy}
          aria-invalid={state.isInvalid}
          className="sr-only"
          disabled={disabled}
          id={field.name}
          name={field.name}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) field.handleChange(file);
            event.target.value = '';
          }}
          ref={input}
          tabIndex={-1}
          type="file"
        />
      </div>
    </FieldFrame>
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

type DateFieldProps = FieldProps & {
  dateMode?: DateValueMode;
  calendarDismissKey?: number | undefined;
  size?: 'sm' | 'default' | 'lg';
  clearLabel?: string;
  earliest?: string;
  latest?: string;
};

type CalendarComponent = typeof import('@/components/ui/calendar').Calendar;

type LoadedCalendar = {
  Calendar: CalendarComponent;
  locale: ComponentProps<CalendarComponent>['locale'];
};

const FIRST_MONTH = new Date(FIRST_DATE_YEAR, 0);

export function DateField({
  dateMode,
  calendarDismissKey,
  label,
  size,
  layout,
  hideErrors,
  description,
  required,
  disabled,
  clearLabel,
  earliest,
  latest,
}: DateFieldProps) {
  const field = useFieldContext<string>();
  const state = useFieldErrors(description);

  return (
    <FieldFrame
      description={description}
      disabled={disabled}
      label={label}
      layout={layout}
      hideErrors={hideErrors}
      required={required}
      state={state}
    >
      <DatePicker
        calendarDismissKey={calendarDismissKey}
        dateMode={dateMode}
        size={size ?? (layout === 'inline' ? 'sm' : 'default')}
        clearLabel={clearLabel}
        earliest={earliest}
        latest={latest}
        describedBy={state.describedBy}
        disabled={disabled}
        id={field.name}
        invalid={state.isInvalid}
        onBlur={field.handleBlur}
        onValueChange={field.handleChange}
        required={required}
        resetKey={field.state.meta.isTouched}
        value={field.state.value}
      />
    </FieldFrame>
  );
}

type DatePickerProps = {
  dateMode?: DateValueMode | undefined;
  size?: 'sm' | 'default' | 'lg';
  id: string;
  value: string;
  onValueChange: (value: string) => void;
  onTextChange?: (value: string) => void;
  label?: string | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  clearLabel?: string | undefined;
  earliest?: string | undefined;
  latest?: string | undefined;
  invalid?: boolean | undefined;
  describedBy?: string | undefined;
  onBlur?: (() => void) | undefined;
  onLeave?: () => void;
  onEnter?: () => void;
  resetKey?: boolean | number;
  calendarSide?: 'top' | 'bottom';
  calendarDismissKey?: number | undefined;
};

type DateEdit = {
  text: string;
  value: string;
  calendarValue: string;
  resetKey: DatePickerProps['resetKey'];
};

let tabKey: KeyboardEvent['nativeEvent'] | undefined;

if (typeof document !== 'undefined') {
  document.addEventListener(
    'keydown',
    (event) => {
      tabKey = event.key === 'Tab' ? event : undefined;
      if (tabKey) {
        setTimeout(() => {
          if (tabKey === event) tabKey = undefined;
        }, 0);
      }
    },
    true,
  );
  document.addEventListener(
    'keyup',
    () => {
      tabKey = undefined;
    },
    true,
  );
  document.addEventListener(
    'pointerdown',
    () => {
      tabKey = undefined;
    },
    true,
  );
}

export function DatePicker({
  dateMode,
  size = 'default',
  id,
  value,
  onValueChange,
  onTextChange,
  label,
  required,
  disabled,
  clearLabel,
  earliest,
  latest,
  invalid,
  describedBy,
  onBlur,
  onLeave,
  onEnter,
  resetKey,
  calendarSide = 'bottom',
  calendarDismissKey = 0,
}: DatePickerProps) {
  const labelId = `${id}-label`;
  const requiredId = `${id}-required`;
  const calendarId = `${id}-calendar`;
  const calendarLabelId = `${id}-calendar-label`;
  const { requiredLabel, dateLanguage, loadDateLocale, calendarLabel } = useDateMessages();
  const dateFormat = useDateFormat();
  const direction = useDirection();
  const group = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const afterCalendar = useRef<HTMLSpanElement>(null);
  const insidePointer = useRef(false);
  const withinControl = useRef(false);
  const moveFocusToCalendar = useRef(false);
  const focusInputOnClose = useRef(false);
  const advancedText = useRef<string | undefined>(undefined);
  const compositionBase = useRef<string | undefined>(undefined);
  const lateComposition = useRef<{ base: string; text: string; result: string }>(undefined);
  const [openedFor, setOpenedFor] = useState<number>();
  const open = openedFor === calendarDismissKey;
  const [loaded, setLoaded] = useState<LoadedCalendar | null>(null);
  const [edit, setEdit] = useState<DateEdit>();
  const [editingFormat, setEditingFormat] = useState<string>();
  const [month, setMonth] = useState<Date>();
  const activeEdit = edit?.value === value && edit.resetKey === resetKey ? edit : undefined;
  const calendarValue = activeEdit?.calendarValue ?? value;
  const selected = useMemo(() => parseEditableDate(calendarValue), [calendarValue]);
  const shown = activeEdit?.text ?? formatDateText(value, editingFormat ?? dateFormat, dateMode);
  const clearable = Boolean(clearLabel && !required);
  const showClear = clearable && Boolean(value) && !disabled;
  const first = useMemo(() => (earliest ? parseDateValue(earliest) : undefined), [earliest]);
  const last = useMemo(() => (latest ? parseDateValue(latest) : undefined), [latest]);
  const calendarRequest = useRef(0);
  const calendarOpen = open && loaded !== null && !disabled;
  const reportPopup = useContext(FieldPopupContext);

  useLayoutEffect(() => {
    reportPopup?.(calendarOpen);
    return () => reportPopup?.(false);
  }, [reportPopup, calendarOpen]);

  const loadCalendar = useCallback(() => {
    const request = ++calendarRequest.current;
    return Promise.all([import('@/components/ui/calendar'), loadDateLocale?.()])
      .then(([module, locale]) => {
        if (calendarRequest.current === request) setLoaded({ Calendar: module.Calendar, locale });
      })
      .catch(() => undefined);
  }, [loadDateLocale]);

  useEffect(() => {
    void loadCalendar();
    return () => {
      calendarRequest.current += 1;
    };
  }, [loadCalendar]);

  useEffect(() => {
    if (calendarOpen || !focusInputOnClose.current) return;
    focusInputOnClose.current = false;
    input.current?.focus();
  }, [calendarOpen]);

  if (edit && !activeEdit) {
    setEdit(undefined);
    setMonth(undefined);
  }

  const openCalendar = () => {
    if (!open) {
      moveFocusToCalendar.current = false;
      setMonth(selected ?? first ?? last ?? new Date());
    }
    setOpenedFor(calendarDismissKey);
    if (!loaded) void loadCalendar();
  };

  const focusCalendar = useCallback((node: HTMLDivElement) => {
    const day = node.querySelector<HTMLElement>('[role="grid"] button[tabindex="0"]');
    const target = day ?? node.querySelector<HTMLElement>('select:not(:disabled)');
    if (target) {
      moveFocusToCalendar.current = false;
      target.focus();
    }
  }, []);

  const attachPopup = useCallback(
    (node: HTMLDivElement | null) => {
      popup.current = node;
      if (node && moveFocusToCalendar.current) focusCalendar(node);
    },
    [focusCalendar],
  );

  const closeCalendar = useCallback(() => {
    moveFocusToCalendar.current = false;
    setOpenedFor(undefined);
  }, []);

  const containsFocus = (target: EventTarget | null) =>
    target instanceof Node && (group.current?.contains(target) || popup.current?.contains(target));

  const leaveControl = () => {
    if (!withinControl.current) return;
    withinControl.current = false;
    insidePointer.current = false;
    setEdit(undefined);
    setEditingFormat(undefined);
    closeCalendar();
    onLeave?.();
  };

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (
      containsFocus(event.relatedTarget) ||
      (event.relatedTarget === null && insidePointer.current)
    )
      return;
    const document = event.currentTarget.ownerDocument;
    setTimeout(() => {
      if (group.current && !containsFocus(document.activeElement)) leaveControl();
    }, 0);
  };

  const pick = useCallback(
    (next: string) => {
      focusInputOnClose.current = calendarOpen;
      setEdit(undefined);
      setMonth(undefined);
      closeCalendar();
      onValueChange(next);
      if (!calendarOpen) input.current?.focus();
    },
    [calendarOpen, closeCalendar, onValueChange],
  );
  const calendar = useMemo(() => {
    if (!loaded) return null;
    let weekday: Intl.DateTimeFormat | undefined;
    return (
      <loaded.Calendar
        captionLayout="dropdown"
        month={month ?? selected ?? first ?? last ?? new Date()}
        onMonthChange={setMonth}
        dir={direction}
        disabled={[...(first ? [{ before: first }] : []), ...(last ? [{ after: last }] : [])]}
        endMonth={new Date(lastDateYear(), 11)}
        formatters={{
          formatWeekdayName: (date) => {
            weekday ??= new Intl.DateTimeFormat(dateLanguage, { weekday: 'narrow' });
            return weekday.format(date);
          },
        }}
        locale={loaded.locale}
        mode="single"
        onSelect={(date: Date | undefined) => pick(date ? toDateValue(date) : '')}
        required={!clearable}
        selected={selected}
        startMonth={FIRST_MONTH}
      />
    );
  }, [loaded, dateLanguage, month, selected, first, last, direction, pick, clearable]);

  const changeText = (text: string) => {
    const parsed = parseDateText(text, editingFormat ?? dateFormat, dateMode);
    const next = parsed ?? unparsedDateValue(text, dateMode);
    if (!open) openCalendar();
    setEdit({
      text,
      value: next,
      calendarValue: parsed ?? (text ? calendarValue : ''),
      resetKey: typeof resetKey === 'boolean' ? true : resetKey,
    });
    const date = parsed ? parseEditableDate(parsed) : undefined;
    if (date) {
      setMonth((shown) =>
        shown?.getFullYear() === date.getFullYear() && shown.getMonth() === date.getMonth()
          ? shown
          : date,
      );
    }
    const change = onTextChange ?? onValueChange;
    change(next);
  };

  const advanceText = (previous: string, text: string) => {
    const afterAdded = activeEdit !== undefined && advancedText.current === previous;
    const advanced = advanceDateText(previous, text, editingFormat ?? dateFormat, afterAdded);
    const addedSeparator = advanced.length > text.length && /[/ .-]$/.test(advanced);
    advancedText.current = addedSeparator ? advanced : undefined;
    return advanced;
  };

  const advanceComposed = (base: string, text: string) =>
    text.length === base.length + 1 && text.startsWith(base) ? advanceText(base, text) : text;

  const focusOpenCalendar = () => {
    if (!open) openCalendar();
    if (popup.current && calendarOpen) focusCalendar(popup.current);
    else moveFocusToCalendar.current = true;
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      closeCalendar();
      input.current?.focus();
    }
    if (event.key !== 'Tab') return;
    if (event.target instanceof Node && popup.current?.contains(event.target)) {
      if (event.shiftKey) {
        event.preventDefault();
        input.current?.focus();
      } else {
        afterCalendar.current?.focus();
      }
    } else if (showClear && event.target === input.current && !event.shiftKey) {
      afterCalendar.current?.focus();
    }
    if (open) closeCalendar();
  };

  return (
    <Popover
      onOpenChange={(next, details) => {
        if (next) {
          openCalendar();
        } else if (
          details.reason === 'focus-out' ||
          (details.reason === 'outside-press' && containsFocus(details.event.target))
        ) {
          details.cancel();
        } else if (details.reason === 'outside-press') {
          closeCalendar();
          if (!containsFocus(group.current?.ownerDocument.activeElement ?? null)) leaveControl();
        } else {
          closeCalendar();
          if (details.reason === 'escape-key') input.current?.focus();
        }
      }}
      open={calendarOpen}
    >
      <InputGroup
        onBlur={handleBlur}
        onFocusCapture={() => {
          withinControl.current = true;
        }}
        onPointerDownCapture={() => {
          withinControl.current = true;
          insidePointer.current = true;
        }}
        onPointerUpCapture={() => {
          insidePointer.current = false;
        }}
        onPointerCancelCapture={() => {
          insidePointer.current = false;
        }}
        onKeyDown={handleKeyDown}
        ref={group}
        size={size}
      >
        {label && (
          <InputGroupAddon width="label">
            <span className="truncate" id={labelId} title={label}>
              {label}
            </span>
          </InputGroupAddon>
        )}
        {required && (
          <span className="sr-only" id={requiredId}>
            {requiredLabel}
          </span>
        )}
        <InputGroupAddon align="inline-start">
          <InputGroupButton
            aria-controls={calendarOpen ? calendarId : undefined}
            aria-expanded={calendarOpen}
            aria-haspopup="dialog"
            aria-labelledby={`${calendarLabelId} ${labelId}`}
            disabled={disabled}
            onClick={() => {
              openCalendar();
              input.current?.focus();
            }}
            onMouseDown={(event) => event.preventDefault()}
            size="icon-xs"
            tabIndex={-1}
          >
            <span className="sr-only" id={calendarLabelId}>
              {calendarLabel}
            </span>
            <CalendarIcon />
          </InputGroupButton>
        </InputGroupAddon>
        <InputGroupInput
          aria-controls={calendarOpen ? calendarId : undefined}
          aria-describedby={describedBy}
          aria-haspopup="dialog"
          aria-invalid={invalid}
          aria-labelledby={`${labelId}${required ? ` ${requiredId}` : ''}`}
          aria-required={required || undefined}
          autoComplete="off"
          disabled={disabled}
          id={id}
          onBlur={() => {
            compositionBase.current = undefined;
            lateComposition.current = undefined;
            advancedText.current = undefined;
            setEdit(undefined);
            setEditingFormat(undefined);
            onBlur?.();
          }}
          onChange={(event) => {
            const { value: text, selectionStart } = event.currentTarget;
            const nativeEvent = event.nativeEvent as InputEvent;
            const typedAtEnd =
              nativeEvent.inputType === 'insertText' &&
              !nativeEvent.isComposing &&
              selectionStart === text.length;
            const composing = nativeEvent.isComposing || /Composition/.test(nativeEvent.inputType);
            const late = composing ? lateComposition.current : undefined;
            lateComposition.current = undefined;
            if (late && !nativeEvent.isComposing) {
              if (text === late.text) changeText(late.result);
              else
                changeText(
                  selectionStart === text.length ? advanceComposed(late.base, text) : text,
                );
              return;
            }
            if (!typedAtEnd && !composing) advancedText.current = undefined;
            changeText(typedAtEnd ? advanceText(shown, text) : text);
          }}
          onCompositionEnd={(event) => {
            const base = compositionBase.current;
            compositionBase.current = undefined;
            if (base === undefined) return;
            const { value: text, selectionStart } = event.currentTarget;
            const result = selectionStart === text.length ? advanceComposed(base, text) : text;
            lateComposition.current = { base, text, result };
            if (result !== text) changeText(result);
          }}
          onCompositionStart={(event) => {
            const { value, selectionStart, selectionEnd } = event.currentTarget;
            const atEnd = selectionStart === selectionEnd && selectionEnd === value.length;
            compositionBase.current = atEnd ? shown : undefined;
            lateComposition.current = undefined;
            if (!atEnd) advancedText.current = undefined;
          }}
          onFocus={() => {
            setEditingFormat((format) => format ?? dateFormat);
            if (tabKey) openCalendar();
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              focusOpenCalendar();
            }
            if (event.key === 'Enter' && onEnter) {
              event.preventDefault();
              onEnter();
            }
          }}
          onPointerDown={openCalendar}
          ref={input}
          spellCheck={false}
          type="text"
          value={shown}
        />
        {showClear && (
          <InputGroupAddon align="inline-end">
            <InputGroupButton aria-label={clearLabel} onClick={() => pick('')} size="icon-xs">
              <XIcon />
            </InputGroupButton>
          </InputGroupAddon>
        )}
        <PopoverContent
          align="start"
          anchor={group}
          aria-labelledby={labelId}
          collisionAvoidance={calendarSide === 'top' ? { side: 'none', align: 'shift' } : undefined}
          finalFocus={false}
          id={calendarId}
          initialFocus={false}
          padding="none"
          ref={attachPopup}
          side={calendarSide}
          width="auto"
        >
          {calendar}
        </PopoverContent>
        <span className="sr-only" ref={afterCalendar} tabIndex={-1} />
      </InputGroup>
    </Popover>
  );
}
