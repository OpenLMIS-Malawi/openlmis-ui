import { useStore } from '@tanstack/react-form';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ParseKeys } from 'i18next';
import { TriangleAlertIcon } from 'lucide-react';
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { useOfflineFailure } from '@/components/app-shell/offline-notice';
import type { ComboboxFieldItem } from '@/components/form/choice-fields';
import { withForm } from '@/components/form/form';
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { reportParameterOptionsOptions } from '@/features/reports/api/queries';
import {
  descendantReportFields,
  lookupDependencies,
  lookupParentKeys,
  resolveReportDependencies,
} from '@/features/reports/lib/report-dependencies';
import { IncompleteLookupError, projectOptions } from '@/features/reports/lib/report-lookups';
import {
  emptyReportFieldValue,
  isReportChoice,
  type ReportChoiceSource,
  type ReportField,
  type ReportFormValues,
  reportFieldRequired,
} from '@/features/reports/lib/report-parameters';
import { isRefused } from '@/lib/http';
import { queryKeys } from '@/lib/key-factory';
import { reportCaughtError } from '@/lib/report-error';

type FieldProps = { field: ReportField; fields: readonly ReportField[]; userId: string };
type ParameterProps = FieldProps & { clearDescendants: boolean };

const EMPTY: ReportFormValues = {};

const LOOKUP_LOADING_KEYS: Partial<Record<string, ParseKeys>> = {
  '/orderables': 'reports.generate.loading-products',
  '/facilities': 'reports.generate.loading-facilities',
  '/facilityTypes': 'reports.generate.loading-facility-types',
  '/geographicZones/search': 'reports.generate.loading-zones',
  '/programs': 'reports.generate.loading-programs',
  '/processingPeriods': 'reports.generate.loading-periods',
};

/** One template parameter, drawn with the control legacy would choose for it. */
export const ReportParameterField = withForm({
  defaultValues: EMPTY,
  props: {} as ParameterProps,
  render: function Render({ form, field: parameter, fields, userId, clearDescendants }) {
    const { t } = useTranslation();
    const description =
      parameter.help === 'geographic-zone'
        ? t('reports.generate.help-geographic-zone')
        : parameter.help === 'due-days'
          ? t('reports.generate.help-due-days')
          : undefined;
    const children = useMemo(
      () => descendantReportFields(parameter.key, fields, clearDescendants),
      [parameter.key, fields, clearDescendants],
    );
    const listeners = children.length
      ? {
          onChange: () => {
            for (const child of children)
              form.setFieldValue(child.key, emptyReportFieldValue(child));
          },
        }
      : undefined;
    const required = useStore(form.store, (state) =>
      reportFieldRequired(parameter, state.values.format),
    );
    const common = { label: parameter.label, required, description };

    if (isReportChoice(parameter))
      return (
        <ReportChoiceField
          form={form}
          field={parameter}
          source={parameter.source}
          required={required}
          fields={fields}
          userId={userId}
          description={description}
          listeners={listeners}
        />
      );
    return (
      <form.AppField name={parameter.key} listeners={listeners}>
        {(control) => {
          switch (parameter.kind) {
            case 'date':
              return (
                <control.DateField
                  {...common}
                  size="lg"
                  clearLabel={required ? undefined : t('reports.generate.clear-date')}
                />
              );
            case 'boolean': {
              const items: ComboboxFieldItem[] = [
                { value: 'true', label: t('reports.generate.true') },
                { value: 'false', label: t('reports.generate.false') },
              ];
              return (
                <control.ComboboxField
                  {...common}
                  size="lg"
                  items={items}
                  placeholder={t('reports.generate.select-option')}
                  emptyMessage={t('reports.generate.no-matches')}
                  clearLabel={t('reports.generate.clear-choice', { name: parameter.label })}
                />
              );
            }
            case 'whole-number':
              return <control.NumberField {...common} controlSize="lg" />;
            default:
              return <control.TextField {...common} controlSize="lg" dir="auto" />;
          }
        }}
      </form.AppField>
    );
  },
});

type ChoiceProps = FieldProps & {
  source: ReportChoiceSource;
  required: boolean;
  description?: string;
  listeners?: { onChange: () => void };
};

const ReportChoiceField = withForm({
  defaultValues: EMPTY,
  props: {} as ChoiceProps,
  render: function Render({
    form,
    field,
    source,
    fields,
    userId,
    description,
    required,
    listeners,
  }) {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const dependencies = lookupDependencies(field);
    const parentKeys = useMemo(
      () => lookupParentKeys(dependencies, fields),
      [dependencies, fields],
    );
    const encodedValues = useStore(form.store, (state) =>
      JSON.stringify(parentKeys.map((key) => state.values[key] ?? null)),
    );
    const values = useMemo(() => {
      const selections = JSON.parse(encodedValues) as ReportFormValues[string][];
      return Object.fromEntries(parentKeys.map((key, index) => [key, selections[index] ?? null]));
    }, [encodedValues, parentKeys]);
    const readsParentOptions = dependencies.some(({ property }) => property);
    const subscribe = useCallback(
      (listener: () => void) => {
        if (!readsParentOptions) return () => {};
        return queryClient.getQueryCache().subscribe(({ type, query }) => {
          if (
            (type === 'updated' || type === 'removed') &&
            query.queryKey[0] === queryKeys.reportParameterOptions.all[0]
          )
            listener();
        });
      },
      [queryClient, readsParentOptions],
    );
    const getSnapshot = useCallback(
      () =>
        JSON.stringify(
          resolveReportDependencies(dependencies, fields, values, (lookup, params) => {
            const state = queryClient.getQueryState(
              reportParameterOptionsOptions(userId, lookup, params).queryKey,
            );
            return state?.data ?? (state?.status === 'error' ? [] : undefined);
          }),
        ),
      [dependencies, fields, queryClient, userId, values],
    );
    const encodedResolution = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
    const resolution = useMemo(
      () => JSON.parse(encodedResolution) as ReturnType<typeof resolveReportDependencies>,
      [encodedResolution],
    );
    const params = resolution.status === 'ready' ? resolution.params : null;
    const lookup = source.type === 'lookup' ? source.lookup : null;
    const multiple = field.kind === 'multi-choice';
    const select = useCallback(
      (items: unknown[]) =>
        lookup
          ? projectOptions(items, lookup.valueProperty, lookup.labelProperty, {
              useLabelAsValue: multiple,
              nestedProperties: lookup.nestedProperties ?? false,
            })
          : [],
      [lookup, multiple],
    );
    const query = useQuery({
      ...reportParameterOptionsOptions(userId, lookup ?? { method: 'GET', path: '' }, params ?? {}),
      enabled: Boolean(lookup && params),
      select,
    });
    const items: readonly ComboboxFieldItem[] =
      source.type === 'static' ? source.options : (query.data ?? []);
    const waitingFor =
      resolution.status === 'waiting'
        ? resolution.parentKeys.map((key) => fields.find((other) => other.key === key)?.label ?? '')
        : [];
    const loading = resolution.status === 'loading' || Boolean(lookup && params && query.isPending);
    const unresolved = resolution.status === 'unavailable';
    const loadingKey =
      field.name === 'district'
        ? 'reports.generate.loading-districts'
        : LOOKUP_LOADING_KEYS[lookup?.path ?? ''];
    const failed = source.type === 'lookup' && query.isError;
    const unsupported = source.type === 'unsupported';
    const blocked = unsupported || !params || loading || (failed && !query.data);

    const common = {
      label: field.label,
      required,
      description:
        waitingFor.length > 0
          ? t('reports.generate.choose-parent-first', { name: waitingFor.join(', ') })
          : unresolved
            ? t('reports.generate.unavailable-dependency')
            : description,
      loading,
      disabled: blocked,
      items,
      placeholder: loading
        ? loadingKey
          ? t(loadingKey)
          : t('reports.generate.loading-field', { name: field.label })
        : !blocked && items.length === 0
          ? t('reports.generate.no-choices')
          : t('reports.generate.select-option'),
      emptyMessage: t('reports.generate.no-matches'),
      size: 'lg' as const,
    };
    return (
      <div className="flex flex-col gap-2" data-report-field={field.key}>
        <form.AppField name={field.key} listeners={listeners}>
          {(control) =>
            multiple ? (
              <control.MultiComboboxField
                {...common}
                searchOnly
                addLabel={(name) => t('reports.generate.add-option', { name })}
                removeLabel={(name) => t('reports.generate.remove-option', { name })}
              />
            ) : (
              <control.ComboboxField
                {...common}
                clearLabel={t('reports.generate.clear-choice', { name: field.label })}
                virtualized
              />
            )
          }
        </form.AppField>
        {unsupported && (
          <Alert variant="destructive">
            <TriangleAlertIcon />
            <AlertTitle>{t('reports.generate.unsupported-title')}</AlertTitle>
            <AlertDescription>{t('reports.generate.unsupported-description')}</AlertDescription>
          </Alert>
        )}
        {failed && (
          <LookupError
            name={field.label}
            error={query.error}
            pending={query.isFetching}
            retry={() => void query.refetch()}
          />
        )}
      </div>
    );
  },
});

function LookupError({
  name,
  error,
  pending,
  retry,
}: {
  name: string;
  error: unknown;
  pending: boolean;
  retry: () => void;
}) {
  const { t } = useTranslation();
  const offline = useOfflineFailure(error, retry);
  useEffect(() => reportCaughtError(error, {}), [error]);
  return (
    <Alert variant="destructive" actionLayout="inline">
      <TriangleAlertIcon />
      <AlertTitle>{t('reports.generate.lookup-error-title', { name })}</AlertTitle>
      <AlertDescription>
        {offline
          ? t('offline.notice-description')
          : isRefused(error)
            ? t('reports.source-refused')
            : error instanceof IncompleteLookupError
              ? t('reports.generate.lookup-incomplete')
              : t('reports.generate.lookup-error-description')}
      </AlertDescription>
      <AlertAction>
        <Button
          type="button"
          data-lookup-retry
          variant="destructive"
          size="sm"
          disabled={pending}
          onClick={retry}
        >
          {pending && <Spinner data-icon="inline-start" />}
          {t('error.try-again')}
        </Button>
      </AlertAction>
    </Alert>
  );
}
