import { createColumnHelper, type PaginationState, useTable } from '@tanstack/react-table';
import { CircleAlertIcon, CircleCheckIcon, CircleXIcon, InfoIcon } from 'lucide-react';
import { type Ref, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type DataTableFeatures,
  DataTableHeaderLabel,
  dataTableFeatures,
} from '@/components/data-table/data-table';
import { DataTablePagination } from '@/components/data-table/data-table-pagination';
import { CellText, TableCards } from '@/components/display/table-cards';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  type ImportOutcome,
  importOutcome,
  resultNotes,
} from '@/features/data-import/lib/import-outcome';
import type { FileResult, RowError } from '@/features/data-import/lib/types';
import { keyedApiErrorText } from '@/lib/api-error';

const ROW_ERRORS_PAGE_SIZE = 10;

const OUTCOMES = {
  imported: {
    variant: 'success',
    icon: CircleCheckIcon,
    title: 'data-import.result.imported',
    description: 'data-import.result.imported-description',
  },
  'partly-imported': {
    variant: 'warning',
    icon: CircleAlertIcon,
    title: 'data-import.result.partly-imported',
    description: 'data-import.result.partly-imported-description',
  },
  'nothing-imported': {
    variant: 'destructive',
    icon: CircleXIcon,
    title: 'data-import.result.nothing-imported',
    description: 'data-import.result.nothing-imported-description',
  },
} as const satisfies Record<ImportOutcome, unknown>;

/** Per-file counts and row errors, as cards: the 42rem form never fits the tables. */
export function ImportResult({
  results,
  headingRef,
}: {
  results: FileResult[];
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const { t } = useTranslation();
  const headingId = useId();
  const outcome = OUTCOMES[importOutcome(results)];
  const Icon = outcome.icon;
  const notes = resultNotes(results);

  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-4">
      <Alert role="note" variant={outcome.variant}>
        <Icon />
        <AlertTitle>
          <h2 className="scroll-mt-24 outline-none" id={headingId} ref={headingRef} tabIndex={-1}>
            {t(outcome.title)}
          </h2>
        </AlertTitle>
        <AlertDescription>{t(outcome.description)}</AlertDescription>
      </Alert>
      {results.length > 0 && <FileCounts results={results} />}
      {notes.length > 0 && (
        <ul className="flex flex-col gap-2 text-muted-foreground text-sm">
          {notes.map(({ file, key }) => (
            <Note key={`${key}-${file}`}>{t(key, { file })}</Note>
          ))}
        </ul>
      )}
      {results
        .filter((result) => result.errors?.length)
        .map((result) => (
          <RowErrors key={result.fileName} result={result} />
        ))}
    </section>
  );
}

function Note({ children }: { children: string }) {
  return (
    <li className="flex items-start gap-2">
      <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </li>
  );
}

const countsHelper = createColumnHelper<DataTableFeatures, FileResult>();

function FileCounts({ results }: { results: FileResult[] }) {
  const { t, i18n } = useTranslation();
  const columns = useMemo(() => {
    const number = new Intl.NumberFormat(i18n.language);
    const count = (
      id: 'totalEntriesCount' | 'successfulEntriesCount' | 'failedEntriesCount',
      label: string,
    ) =>
      countsHelper.display({
        id,
        meta: { label },
        header: () => <DataTableHeaderLabel>{label}</DataTableHeaderLabel>,
        cell: ({ row }) => {
          const value = row.original[id];
          if (id !== 'failedEntriesCount' || value === 0) return number.format(value);
          return (
            <span className="inline-flex items-center gap-1.5 text-destructive">
              <CircleXIcon aria-hidden="true" className="size-4 shrink-0" />
              {t('data-import.result.failed-count', { count: value })}
            </span>
          );
        },
      });
    return countsHelper.columns([
      countsHelper.display({
        id: 'file',
        meta: { label: t('data-import.result.file') },
        header: () => <DataTableHeaderLabel>{t('data-import.result.file')}</DataTableHeaderLabel>,
        cell: ({ row }) => <CellText dir="ltr">{row.original.fileName}</CellText>,
      }),
      count('totalEntriesCount', t('data-import.result.total')),
      count('successfulEntriesCount', t('data-import.result.imported-count')),
      count('failedEntriesCount', t('data-import.result.failed')),
    ]);
  }, [t, i18n.language]);
  const table = useTable({
    features: dataTableFeatures,
    columns,
    data: results,
    getRowId: (row) => row.fileName,
    manualPagination: true,
    manualSorting: true,
    enableSorting: false,
  });
  return <TableCards table={table} title="file" />;
}

const errorsHelper = createColumnHelper<DataTableFeatures, RowError>();

// Empty values stay '' so the cards show their empty-value mark.
const optionalText = (value: string | null | undefined) =>
  value ? <CellText>{value}</CellText> : '';

function RowErrors({ result }: { result: FileResult }) {
  const { t } = useTranslation();
  const headingId = useId();
  const rows = result.errors ?? [];
  const hasRole = rows.some((row) => row.role);
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: ROW_ERRORS_PAGE_SIZE,
  });
  const start = pagination.pageIndex * pagination.pageSize;
  const page = rows.slice(start, start + pagination.pageSize);
  const columns = useMemo(
    () =>
      errorsHelper.columns([
        errorsHelper.display({
          id: 'username',
          meta: { label: t('data-import.result.username') },
          header: () => (
            <DataTableHeaderLabel>{t('data-import.result.username')}</DataTableHeaderLabel>
          ),
          cell: ({ row }) => optionalText(row.original.username),
        }),
        ...(hasRole
          ? [
              errorsHelper.display({
                id: 'role',
                meta: { label: t('data-import.result.role') },
                header: () => (
                  <DataTableHeaderLabel>{t('data-import.result.role')}</DataTableHeaderLabel>
                ),
                cell: ({ row }) => optionalText(row.original.role),
              }),
            ]
          : []),
        errorsHelper.display({
          id: 'errors',
          meta: { label: t('data-import.result.errors') },
          header: () => (
            <DataTableHeaderLabel>{t('data-import.result.errors')}</DataTableHeaderLabel>
          ),
          cell: ({ row }) => (
            <CellText overflow="wrap">
              {[...new Set(row.original.errors)].map((error) => (
                <span className="block" key={error}>
                  {keyedApiErrorText(error, undefined, t) ?? error}
                </span>
              ))}
            </CellText>
          ),
        }),
      ]),
    [t, hasRole],
  );
  const table = useTable({
    features: dataTableFeatures,
    columns,
    data: page,
    rowCount: rows.length,
    manualPagination: true,
    manualSorting: true,
    enableSorting: false,
    state: { pagination },
    onPaginationChange: setPagination,
  });
  const footer = rows.length > ROW_ERRORS_PAGE_SIZE && <DataTablePagination table={table} />;
  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-2">
      <h3 className="font-medium text-sm" id={headingId}>
        {t('data-import.result.row-errors', { file: result.fileName })}
      </h3>
      <TableCards footer={footer} table={table} title="username" />
    </section>
  );
}
