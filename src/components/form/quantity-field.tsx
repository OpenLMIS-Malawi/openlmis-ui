import { useStore } from '@tanstack/react-form';
import { Fragment } from 'react';
import {
  FieldFrame,
  type FieldProps,
  HiddenFromView,
  useFieldErrors,
} from '@/components/form/field-frame';
import { useFieldContext } from '@/components/form/form-context';
import { type QuantityValue, updateQuantityValue } from '@/components/form/quantity-value';
import { Input } from '@/components/ui/input';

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
