import { revalidateLogic } from '@tanstack/react-form';
import { FileDownIcon, Settings2Icon } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { InvalidSubmitDialog } from '@/components/display/invalid-submit-dialog';
import { useAppForm } from '@/components/form/form';
import { FieldLabelText } from '@/components/form/form-fields';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { FieldDescription, FieldGroup } from '@/components/ui/field';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import { apiBase } from '@/features/reports/api/api';
import { useReportGeneration } from '@/features/reports/components/report-delivery';
import { ReportParameterField } from '@/features/reports/components/report-parameter-field';
import {
  classifyParameters,
  emptyReportValues,
  REPORT_FORMATS,
  reportParametersSchema,
  resolveReportFormats,
  serializeReportParams,
} from '@/features/reports/lib/report-parameters';
import type { ReportFormat, ReportTemplate } from '@/features/reports/lib/types';
import { MALAWI_REPORT_MODULE } from '@/lib/malawi-reports';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

type Props = { template: ReportTemplate; module: string; userId: string };

const FORMAT_OPTIONS = REPORT_FORMATS.map((format) => ({
  value: format,
  label: format.toUpperCase(),
}));

export function ReportParametersForm({ template, module, userId }: Props) {
  const { t } = useTranslation();
  const formRef = useRef<HTMLFormElement>(null);
  const generateRef = useRef<HTMLButtonElement>(null);
  const [invalidOpen, setInvalidOpen] = useState(false);
  const fields = useMemo(
    () =>
      classifyParameters(template.templateParameters, apiBase(), { module, name: template.name }),
    [template.templateParameters, module, template.name],
  );
  const formats = useMemo(
    () => resolveReportFormats(template.supportedFormats, module),
    [template.supportedFormats, module],
  );
  const formatOptions = FORMAT_OPTIONS.filter(({ value }) => formats.includes(value));
  const schema = useMemo(() => reportParametersSchema(fields, formats), [fields, formats]);
  const generation = useReportGeneration({
    userId,
    module,
    reportId: template.id,
    reportName: template.name,
  });
  const form = useAppForm({
    defaultValues: emptyReportValues(fields, formats),
    validationLogic: revalidateLogic({ mode: 'submit', modeAfterSubmission: 'change' }),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) => {
      const values = { ...value };
      generation.generate(values.format as ReportFormat, (language) =>
        serializeReportParams(fields, values, language),
      );
    },
    onSubmitInvalid: () => setInvalidOpen(true),
  });

  const generateDisabled = generation.isPending || generation.offline;
  return (
    <form
      ref={formRef}
      noValidate
      aria-busy={generation.isPending}
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <FieldGroup>
        {fields.length === 0 && (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Settings2Icon />
              </EmptyMedia>
              <EmptyTitle>{t('reports.generate.no-options')}</EmptyTitle>
              <EmptyDescription>{t('reports.generate.no-options-description')}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
        {fields.length > 0 && (
          <>
            <div className="flex flex-col gap-5" data-tour={TOUR_ANCHORS.reportOptions}>
              {fields.map((field, index) => (
                <div
                  data-tour={index === 0 ? TOUR_ANCHORS.reportFirstOption : undefined}
                  key={field.key}
                >
                  <ReportParameterField
                    form={form}
                    field={field}
                    fields={fields}
                    userId={userId}
                    clearDescendants={module === MALAWI_REPORT_MODULE}
                  />
                </div>
              ))}
            </div>
            <Separator />
          </>
        )}
        <div className="flex flex-col gap-2" data-tour={TOUR_ANCHORS.reportFormat}>
          <form.AppField name="format">
            {(field) => (
              <field.RadioGroupField
                label={<FieldLabelText label={t('reports.generate.format')} required />}
                options={formatOptions}
                variant="tile"
              />
            )}
          </form.AppField>
          <FieldDescription>{t('reports.generate.format-description')}</FieldDescription>
        </div>
        <div className="flex flex-col gap-3">
          {generation.isPending && (
            <p className="text-muted-foreground text-sm">{t('reports.generate.long-running')}</p>
          )}
          {generation.disabledReason && (
            <p className="text-muted-foreground text-sm">{generation.disabledReason}</p>
          )}
          <div className="flex flex-col-reverse gap-2 @xl/main:flex-row @xl/main:justify-end">
            {generation.isPending && (
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => {
                  generation.cancel();
                  generateRef.current?.focus();
                }}
              >
                {t('reports.generate.cancel')}
              </Button>
            )}
            <Button
              data-tour={generateDisabled ? undefined : TOUR_ANCHORS.reportGenerate}
              ref={generateRef}
              type="submit"
              size="lg"
              focusableWhenDisabled
              disabled={generateDisabled}
            >
              {generation.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <FileDownIcon data-icon="inline-start" />
              )}
              {generation.isPending
                ? t('reports.generate.generating')
                : t('reports.generate.submit')}
            </Button>
          </div>
        </div>
      </FieldGroup>
      <InvalidSubmitDialog
        open={invalidOpen}
        onOpenChange={setInvalidOpen}
        title={t('reports.generate.invalid-title')}
        description={t('reports.generate.invalid-description')}
        closeLabel={t('dialog.close')}
        finalFocus={false}
        onOpenChangeComplete={(open) => {
          if (open) return;
          const invalid = formRef.current?.querySelectorAll<HTMLElement>('[aria-invalid="true"]');
          for (const control of invalid ?? []) {
            const target = control.matches(':disabled, [aria-disabled="true"]')
              ? control
                  .closest('[data-report-field]')
                  ?.querySelector<HTMLElement>('[data-lookup-retry]:not(:disabled)')
              : control;
            target?.focus();
            if (target && document.activeElement === target) return;
          }
          generateRef.current?.focus();
        }}
      />
    </form>
  );
}
