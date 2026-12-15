import { FileIcon, PaperclipIcon, Trash2Icon, UploadIcon } from 'lucide-react';
import { type ComponentProps, type ReactNode, useRef } from 'react';
import { FieldFrame, type FieldProps, useFieldErrors } from '@/components/form/field-frame';
import { useFieldContext } from '@/components/form/form-context';
import { useRequiredLabel } from '@/components/form/form-messages';
import { Button } from '@/components/ui/button';
import { FieldDescription } from '@/components/ui/field';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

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
