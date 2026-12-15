import { InfoIcon, TriangleAlertIcon } from 'lucide-react';
import { createContext, type ReactNode, useState } from 'react';
import { useFieldContext } from '@/components/form/form-context';
import { useAboutLabel, useFormatError } from '@/components/form/form-messages';
import { SettingsRowFrame } from '@/components/form/settings-list';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/** `row` for a `SettingsList` row; `inline` keeps the label for screen readers only, e.g. in a table. */
type FieldLayout = 'stacked' | 'row' | 'inline';

export type FieldProps = {
  label: ReactNode;
  description?: ReactNode;
  required?: boolean;
  disabled?: boolean;
  layout?: FieldLayout;
  hideErrors?: boolean;
};

export type FieldFrameProps = FieldProps & {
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
export function useFieldErrors(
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

export function RowExtras({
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

export const FieldPopupContext = createContext<((open: boolean) => void) | null>(null);

/** Label, control, description and error, laid out as the field's `layout` asks. */
export function FieldFrame({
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
