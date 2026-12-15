import { EyeIcon, EyeOffIcon } from 'lucide-react';
import { useState } from 'react';
import {
  FieldFrame,
  type FieldFrameProps,
  type FieldProps,
  useFieldErrors,
} from '@/components/form/field-frame';
import { useFieldContext } from '@/components/form/form-context';
import { Input } from '@/components/ui/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group';
import { Textarea } from '@/components/ui/textarea';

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
