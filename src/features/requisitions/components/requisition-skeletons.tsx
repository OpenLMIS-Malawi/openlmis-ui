import { PlusIcon } from 'lucide-react';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DataTableCard,
  DataTableFooter,
  DataTableHeaderLabel,
} from '@/components/data-table/data-table';
import { DataTablePaginationSkeleton } from '@/components/data-table/data-table-pagination';
import {
  CardBand,
  CardControlRow,
  CardList,
  CardListItem,
  CardRows,
} from '@/components/display/card-list';
import { DraftStatusSkeleton } from '@/components/display/draft-status';
import { QuantityHeaderSizer } from '@/components/display/quantity-header-sizer';
import {
  RecordSummary,
  RecordSummaryFieldSkeleton,
  RecordSummaryFields,
  RecordSummaryHeading,
} from '@/components/display/record-summary';
import { SettingsRowFrame } from '@/components/form/settings-list';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useSkipWidth } from '@/features/requisitions/components/patients-grid';
import { DraftComment } from '@/features/requisitions/components/requisition-comment-field';
import { cardControlWidth } from '@/features/requisitions/components/requisition-edit-cards';
import type { GridEditing, GridSearch } from '@/features/requisitions/components/requisition-grid';
import { RequisitionGridHeader } from '@/features/requisitions/components/requisition-grid-header';
import { RequisitionGridToolbar } from '@/features/requisitions/components/requisition-grid-toolbar';
import {
  RequisitionPricesNotice,
  showsIndicativePrices,
} from '@/features/requisitions/components/requisition-prices-notice';
import { RequisitionTotalsSkeleton } from '@/features/requisitions/components/requisition-totals';
import { SetAllApprovedZeroButton } from '@/features/requisitions/components/set-all-approved-zero-button';
import { SkipButtons } from '@/features/requisitions/components/skip-controls';
import { canRemoveLine } from '@/features/requisitions/lib/draft';
import {
  PATIENT_DISEASES,
  PATIENT_MONTHS,
  parsePatients,
  patientRowLabel,
} from '@/features/requisitions/lib/patients';
import {
  columnViewKey,
  defaultRequisitionTab,
  type GridColumn,
  gridColumns,
  type RequisitionTab,
} from '@/features/requisitions/lib/template';
import type { RequisitionRecord } from '@/features/requisitions/lib/types';
import { useCardLayout, useCardView } from '@/hooks/use-card-view';
import type { QuantityUnit } from '@/lib/quantity';
import { toPaginationState } from '@/lib/table-search';
import { cn } from '@/lib/utils';

export type PendingEditing = Omit<GridEditing, 'editor' | 'pending'> & {
  deviceAvailable: boolean;
  setAllApprovedZero?: boolean;
};

function TextLine({ text, width }: { text: string; width: string }) {
  return (
    <div className={cn('relative max-w-full', text, width)}>
      <span aria-hidden className="invisible">
        .
      </span>
      <div className="absolute inset-x-0 inset-y-1">
        <Skeleton fill />
      </div>
    </div>
  );
}

function Block({ size }: { size: string }) {
  return (
    <div className={size}>
      <Skeleton fill />
    </div>
  );
}

export function RequisitionHeaderSkeleton({ record }: { record?: RequisitionRecord }) {
  const { t } = useTranslation();
  const fields = [
    'requisitions.requisition.facility',
    'requisitions.requisition.operated-by',
    'requisitions.requisition.district',
    'requisitions.requisition.region',
    'requisitions.requisition.period',
    ...(record?.datePhysicalStockCountCompleted
      ? (['requisitions.requisition.physical-count-date'] as const)
      : []),
    'requisitions.requisition.status',
  ] as const;
  return (
    <RecordSummary aria-busy>
      <RecordSummaryHeading>
        {record ? (
          t(
            record.emergency
              ? 'requisitions.requisition.emergency'
              : record.reportOnly
                ? 'requisitions.requisition.report-only'
                : 'requisitions.requisition.regular',
          )
        ) : (
          <TextLine text="text-sm" width="w-16" />
        )}
      </RecordSummaryHeading>
      <RecordSummaryFields>
        {fields.map((id) => (
          <RecordSummaryFieldSkeleton key={id} label={t(id)} />
        ))}
      </RecordSummaryFields>
    </RecordSummary>
  );
}

export function RequisitionCommentsSkeleton({
  record,
  canComment = false,
}: {
  record?: RequisitionRecord;
  canComment?: boolean;
}) {
  const { t } = useTranslation();
  const hasMessages = !!record?.statusHistory?.some((entry) => entry.statusMessageDto);
  const draft = canComment ? (record?.draftStatusMessage ?? '') : '';
  return (
    <div aria-busy className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="font-semibold text-sm">{t('requisitions.requisition.comments')}</div>
        <div className="min-w-8 flex-1">
          <Separator />
        </div>
        {hasMessages && (
          <Button variant="outline" size="lg" disabled>
            {t('requisitions.requisition.view-history')}
          </Button>
        )}
        {canComment && !draft && (
          <Button variant="outline" size="lg" disabled>
            <PlusIcon data-icon="inline-start" />
            {t('requisitions.edit.add-comment')}
          </Button>
        )}
      </div>
      {draft && <DraftComment text={draft} pending onEdit={noop} onRemove={noop} />}
      {hasMessages ? (
        <DataTableCard>
          <div className="divide-y">
            <CardBand>
              <Block size="h-5 w-24" />
              <Block size="h-4 w-44 max-w-full" />
            </CardBand>
            <div className="px-4 py-3">
              <TextLine text="text-sm leading-relaxed" width="w-56" />
            </div>
          </div>
        </DataTableCard>
      ) : (
        !draft && (
          <div className="rounded-xl border border-dashed px-4 py-3">
            <TextLine text="text-sm" width="w-32" />
          </div>
        )
      )}
    </div>
  );
}

export function RequisitionTabsPending({
  record,
  showNonFullSupply = true,
  tab,
  ...grid
}: {
  record?: RequisitionRecord;
  showNonFullSupply?: boolean;
  tab?: RequisitionTab;
} & Omit<Parameters<typeof RequisitionGridPending>[0], 'record' | 'tab'>) {
  const { t } = useTranslation();
  const patients = !!record?.template.patientsTabEnabled;
  const tabs: { value: RequisitionTab; label: string }[] = [
    ...(patients
      ? [{ value: 'patients' as const, label: t('requisitions.requisition.patients') }]
      : []),
    {
      value: 'fullSupply',
      label: t(
        patients ? 'requisitions.requisition.priority' : 'requisitions.requisition.full-supply',
      ),
    },
    ...(showNonFullSupply
      ? [
          {
            value: 'nonFullSupply' as const,
            label: t(
              patients
                ? 'requisitions.requisition.additional'
                : 'requisitions.requisition.non-full-supply',
            ),
          },
        ]
      : []),
  ];
  const active =
    tab && tabs.some(({ value }) => value === tab)
      ? tab
      : record
        ? defaultRequisitionTab(record.template)
        : 'fullSupply';
  return (
    <>
      <Tabs spacing="page" value={active}>
        <TabsList size="lg" wrap="column" aria-label={t('requisitions.requisition.tabs')}>
          {tabs.map(({ value, label }) => (
            <TabsTrigger key={value} value={value} disabled>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {showsIndicativePrices(record?.status) && <RequisitionPricesNotice />}
        <TabsContent value={active}>
          {active === 'patients' ? (
            <PatientsGridPending />
          ) : (
            <RequisitionGridPending record={record} tab={active} {...grid} />
          )}
        </TabsContent>
      </Tabs>
      <RequisitionTotalsSkeleton showNonFullSupply={showNonFullSupply} />
    </>
  );
}

const PENDING_COLUMNS = [
  'product',
  'quantity',
  'stock',
  'requested',
  'approved',
  'remarks',
] as const;
const PAGE_ROWS = toPaginationState({}).pageSize;

function RequisitionGridPending({
  canSwitch = false,
  record,
  tab,
  unit = 'DOSES',
  editing,
  supplyingStock = false,
  search = {},
}: {
  canSwitch?: boolean;
  record?: RequisitionRecord;
  search?: Pick<GridSearch, 'product' | 'skipped'>;
  tab?: RequisitionTab;
  unit?: QuantityUnit;
  editing?: PendingEditing;
  supplyingStock?: boolean;
}) {
  const { t } = useTranslation();
  const activeTab = tab ?? (record ? defaultRequisitionTab(record.template) : 'fullSupply');
  const columns: GridColumn[] = record
    ? gridColumns(
        record.template,
        {
          tab: activeTab,
          status: record.status,
          emergency: record.emergency,
          supplyingStock: supplyingStock && !record.supplyingFacilityAccessDenied,
        },
        t,
      )
    : PENDING_COLUMNS.map((name) => ({
        name,
        label: t(`requisitions.requisition.${name}`),
        sticky: false,
        definition: '',
        kind: 'text',
        convertsToPacks: false,
      }));
  const view = useCardView<HTMLDivElement>(
    columns.filter((column) => !column.sticky).map((column) => ({ id: column.name })),
    columnViewKey(record?.template),
  );
  const editable = !!editing?.editable;
  const fullSupply = activeTab === 'fullSupply';
  const removable = canRemoveLine(fullSupply, editable, record?.status);
  const stockBased = !!record?.template.populateStockOnHandFromStockCards;
  const visible = columns.filter(
    (column) =>
      view.columnView.visibility[column.name] !== false &&
      !(view.cards && column.name === 'orderable.productCode'),
  );
  const isControl = (column: GridColumn) =>
    editable &&
    (editing.editableColumns.includes(column.name) ||
      column.kind === 'skip' ||
      (column.kind === 'adjustments' && !stockBased));
  const lineCount = record ? Math.min(PAGE_ROWS, record.requisitionLineItems.length) : PAGE_ROWS;
  const lines = Array.from({ length: lineCount }, (_, index) => index);
  const addProduct =
    editable && (fullSupply ? editing.addFullSupplyProduct : editing.addNonFullSupplyProduct);
  const status = editable && editing.deviceAvailable && <DraftStatusSkeleton />;
  const cell = (column: GridColumn, cards: boolean) => {
    if (column.kind === 'skip')
      return cards && !editable ? (
        <Block size="h-5 w-12" />
      ) : cards ? (
        <Block size="size-4" />
      ) : (
        <div className="flex justify-center">
          <Block size="size-4" />
        </div>
      );
    if (column.kind === 'adjustments' && !stockBased)
      return (
        <div
          className={cards ? 'flex items-center gap-2' : 'flex items-center justify-between gap-2'}
        >
          <Block size={cards ? 'size-7' : 'size-6'} />
          <Block size="h-4 w-6" />
        </div>
      );
    if (isControl(column)) return <Block size={cards ? 'h-8 w-full' : 'h-7 w-full min-w-16'} />;
    return <TextLine text="text-sm" width={cards ? 'w-16' : 'w-3/4'} />;
  };
  return (
    <div aria-busy ref={view.measure} className="flex min-w-0 flex-col gap-4">
      {view.cards && status && <div className="flex">{status}</div>}
      <RequisitionGridToolbar
        disabled
        columns={columns}
        view={view}
        search={search}
        onSearchChange={noop}
        showSearch={!!editing?.productFilter && activeTab === 'fullSupply'}
        showSkipFilter={!!editing?.skippedFilter && activeTab === 'fullSupply'}
        unit={unit}
        setUnit={noop}
        canSwitch={canSwitch}
        extra={
          <>
            {editable && editing.skipLines && fullSupply && !record?.emergency && (
              <SkipButtons disabled />
            )}
            {editing?.setAllApprovedZero && <SetAllApprovedZeroButton disabled />}
          </>
        }
        status={!view.cards && status}
        action={
          addProduct ? (
            <Button size="lg" disabled>
              <PlusIcon />
              {t('requisitions.edit.add-product')}
            </Button>
          ) : undefined
        }
      />
      {view.cards ? (
        <CardList footer={<DataTablePaginationSkeleton />}>
          {lineCount > 0 && (
            <li>
              <div className="px-1 pt-2">
                <TextLine text="text-base" width="w-32" />
              </div>
            </li>
          )}
          {lines.map((line) => (
            <CardListItem key={line}>
              <CardBand>
                <TextLine text="text-sm" width="w-40" />
                {removable && <Block size="size-8" />}
              </CardBand>
              <CardRows>
                {visible
                  .filter((column) => column.kind !== 'product')
                  .map((column) =>
                    isControl(column) ? (
                      <CardControlRow
                        key={column.name}
                        label={column.label}
                        width={cardControlWidth(column, unit)}
                      >
                        {cell(column, true)}
                      </CardControlRow>
                    ) : (
                      <SettingsRowFrame
                        key={column.name}
                        label={<span className="text-sm">{column.label}</span>}
                      >
                        {cell(column, true)}
                      </SettingsRowFrame>
                    ),
                  )}
              </CardRows>
            </CardListItem>
          ))}
        </CardList>
      ) : (
        <DataTableCard>
          <Table density="compact" layout="auto">
            <TableHeader>
              <TableRow pinned surface="muted">
                {visible.map((column) => (
                  <TableHead key={column.name} width={column.kind === 'skip' ? 'fit' : undefined}>
                    <RequisitionGridHeader
                      label={column.label}
                      definition={column.definition}
                      align={column.kind === 'skip' ? 'center' : 'start'}
                    />
                    {editable &&
                      column.kind === 'quantity' &&
                      editing.editableColumns.includes(column.name) && (
                        <QuantityHeaderSizer unit={unit} />
                      )}
                  </TableHead>
                ))}
                {removable && <TableHead />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {lineCount > 0 && (
                <TableRow pinned surface="primary">
                  <TableCell colSpan={visible.length + (removable ? 1 : 0)}>
                    <div className="ps-6">
                      <TextLine text="text-sm" width="w-32" />
                    </div>
                  </TableCell>
                </TableRow>
              )}
              {lines.map((line) => (
                <TableRow key={line} pinned>
                  {visible.map((column) => (
                    <TableCell key={column.name}>{cell(column, false)}</TableCell>
                  ))}
                  {removable && (
                    <TableCell>
                      <Block size="size-7" />
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
            {visible.some((column) => column.name === 'totalCost') && (
              <TableFooter>
                <TableRow pinned surface="muted">
                  {visible.map((column, index) => (
                    <TableCell key={column.name}>
                      {index === 0 ? (
                        t('requisitions.requisition.total')
                      ) : column.name === 'totalCost' ? (
                        <TextLine text="text-sm" width="w-16" />
                      ) : null}
                    </TableCell>
                  ))}
                  {removable && <TableCell />}
                </TableRow>
              </TableFooter>
            )}
          </Table>
          <DataTableFooter>
            <DataTablePaginationSkeleton />
          </DataTableFooter>
        </DataTableCard>
      )}
    </div>
  );
}

const noop = () => {};

function PatientsGridPending() {
  const { t, i18n } = useTranslation();
  const { measure, cards } = useCardLayout<HTMLDivElement>();
  const patients = parsePatients(null);
  const { skipRef, skipWidth } = useSkipWidth(cards);
  const groups = PATIENT_DISEASES.map((disease) => {
    const heading = t(
      disease === 'TBData' ? 'requisitions.patients.tb' : 'requisitions.patients.leprosy',
    );
    return (
      <Fragment key={disease}>
        {cards ? (
          <li>
            <h2 className="px-1 pt-2 font-semibold text-base">
              <bdi>{heading}</bdi>
            </h2>
          </li>
        ) : (
          <TableRow surface="primary">
            <TableCell colSpan={14}>
              <div className="sticky start-1.5 w-fit ps-6">
                <bdi>{heading}</bdi>
              </div>
            </TableCell>
          </TableRow>
        )}
        {patients[disease][0].map((row) =>
          cards ? (
            <CardListItem key={row.key}>
              <CardBand>
                <bdi>{patientRowLabel(t, row.key)}</bdi>
              </CardBand>
              <CardRows>
                <CardControlRow label={t('requisitions.patients.skip')} width="fit">
                  <div className="size-4">
                    <Skeleton fill />
                  </div>
                </CardControlRow>
                {PATIENT_MONTHS.filter((month) => !row.data[month].disabled).map((month) => (
                  <CardControlRow
                    key={month}
                    label={t('requisitions.patients.month', {
                      month: new Intl.NumberFormat(i18n.language).format(month + 1),
                    })}
                  >
                    <div className="h-8 w-full">
                      <Skeleton fill />
                    </div>
                  </CardControlRow>
                ))}
              </CardRows>
            </CardListItem>
          ) : (
            <TableRow key={row.key} pinned>
              <TableCell sticky>
                <div className="flex justify-center">
                  <div className="size-7">
                    <Skeleton fill />
                  </div>
                </div>
              </TableCell>
              <TableCell sticky stickyOffset={skipWidth}>
                <bdi>{patientRowLabel(t, row.key)}</bdi>
              </TableCell>
              {PATIENT_MONTHS.map((month) => (
                <TableCell key={month}>
                  {!row.data[month].disabled && (
                    <div className="h-7 min-w-20">
                      <Skeleton fill />
                    </div>
                  )}
                </TableCell>
              ))}
            </TableRow>
          ),
        )}
      </Fragment>
    );
  });
  return (
    <div ref={measure} aria-busy="true">
      {cards ? (
        <CardList>{groups}</CardList>
      ) : (
        <DataTableCard>
          <Table density="compact" layout="auto">
            <TableHeader surface="muted">
              <TableRow pinned surface="muted">
                <TableHead ref={skipRef} sticky>
                  <DataTableHeaderLabel>{t('requisitions.patients.skip')}</DataTableHeaderLabel>
                </TableHead>
                <TableHead sticky stickyOffset={skipWidth}>
                  <DataTableHeaderLabel>
                    {t('requisitions.patients.month-of-treatment')}
                  </DataTableHeaderLabel>
                </TableHead>
                {PATIENT_MONTHS.map((month) => (
                  <TableHead key={month}>
                    <DataTableHeaderLabel>
                      {new Intl.NumberFormat(i18n.language).format(month + 1)}
                    </DataTableHeaderLabel>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>{groups}</TableBody>
          </Table>
        </DataTableCard>
      )}
    </div>
  );
}
