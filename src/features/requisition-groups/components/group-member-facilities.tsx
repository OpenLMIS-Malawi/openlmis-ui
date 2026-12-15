import { useStore } from '@tanstack/react-form';
import { createColumnHelper, useTable } from '@tanstack/react-table';
import type { TFunction } from 'i18next';
import { BuildingIcon, PlusIcon, SearchXIcon } from 'lucide-react';
import { type ReactNode, type Ref, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DataTable,
  DataTableColumnHeader,
  DataTableEmpty,
  type DataTableFeatures,
  DataTableHeaderLabel,
  type DataTableInstance,
  DataTableSkeleton,
  DataTableToolbar,
  dataTableFeatures,
} from '@/components/data-table/data-table';
import { DataTablePagination } from '@/components/data-table/data-table-pagination';
import { DataTableSearch } from '@/components/data-table/data-table-search';
import { DataTableViewOptions } from '@/components/data-table/data-table-view-options';
import type { useColumnVisibility } from '@/components/data-table/responsive-columns';
import { TableCards, TableCardsSkeleton } from '@/components/display/table-cards';
import { FlagBadge } from '@/components/shared/flag-badge';
import { Button } from '@/components/ui/button';
import type { MemberFacility } from '@/features/reference-data/lib/types';
import { AddFacilityDialog } from '@/features/requisition-groups/components/add-group-facility-dialog';
import {
  focusAfterRemove,
  RemoveButton,
} from '@/features/requisition-groups/components/group-row-actions';
import type { GroupForm } from '@/features/requisition-groups/components/requisition-group-editor';
import {
  DEFAULT_MEMBER_SORT,
  memberPage,
  type RequisitionGroupEditorSearch,
} from '@/features/requisition-groups/lib/members';
import { useCardView } from '@/hooks/use-card-view';
import { usePagedTableSearch } from '@/hooks/use-page-start';
import { type SearchChange, searchSort } from '@/lib/table-search';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

const MEMBER_COLUMNS = [
  { id: 'type', labelKey: 'requisition-groups.form.type', hideBelow: '3xl' },
  { id: 'enabled', labelKey: 'requisition-groups.form.enabled', hideBelow: '2xl' },
  { id: 'zone', labelKey: 'requisition-groups.form.zone', hideBelow: 'lg' },
] as const;

const memberColumn = createColumnHelper<DataTableFeatures, MemberFacility>();

function memberColumns(t: TFunction, remove?: (id: string, visible: number) => void) {
  return memberColumn.columns([
    memberColumn.accessor('name', {
      cell: ({ getValue }) => (
        <span className="whitespace-normal break-words" dir="auto">
          {getValue()}
        </span>
      ),
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t('requisition-groups.form.facility-name')} />
      ),
    }),
    memberColumn.accessor((row) => row.geographicZone?.name ?? '', {
      id: 'zone',
      cell: ({ getValue }) =>
        getValue() ? (
          <span className="whitespace-normal break-words" dir="auto">
            {getValue()}
          </span>
        ) : null,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t('requisition-groups.form.zone')} />
      ),
      meta: { label: t('requisition-groups.form.zone') },
    }),
    memberColumn.accessor((row) => row.type?.name ?? '', {
      id: 'type',
      cell: ({ getValue }) =>
        getValue() ? (
          <span className="whitespace-normal break-words" dir="auto">
            {getValue()}
          </span>
        ) : null,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t('requisition-groups.form.type')} />
      ),
      meta: { label: t('requisition-groups.form.type') },
    }),
    memberColumn.accessor('enabled', {
      meta: { className: 'w-40', label: t('requisition-groups.form.enabled') },
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t('requisition-groups.form.enabled')} />
      ),
      cell: ({ getValue }) => (
        <FlagBadge
          value={getValue()}
          trueLabel={t('requisition-groups.form.yes')}
          falseLabel={t('requisition-groups.form.no')}
        />
      ),
    }),
    memberColumn.display({
      id: 'actions',
      header: () =>
        remove && <DataTableHeaderLabel>{t('requisition-groups.actions')}</DataTableHeaderLabel>,
      meta: { className: 'w-24' },
      cell: ({ row }) =>
        remove && (
          <RemoveButton
            name={row.original.name}
            label={t('requisition-groups.form.remove-facility', {
              facility: row.original.name,
            })}
            onClick={() => remove(row.original.id, row.index)}
          />
        ),
    }),
  ]);
}

function useMemberColumnView() {
  const { columnView, ...rest } = useCardView(
    MEMBER_COLUMNS,
    'requisition-group-members.column-visibility',
  );
  return { view: columnView, ...rest };
}

const MEMBER_SORT_COLUMNS = [
  { id: 'name', labelKey: 'requisition-groups.form.facility-name' },
  { id: 'zone', labelKey: 'requisition-groups.form.zone' },
  { id: 'type', labelKey: 'requisition-groups.form.type' },
  { id: 'enabled', labelKey: 'requisition-groups.form.enabled' },
] as const;

const noop = () => {};

function MembersToolbar({
  view,
  layout,
  search,
  onSortChange,
  readOnly,
  query,
  disabled = false,
  addRef,
  onAdd,
  onQueryChange,
}: {
  view: ReturnType<typeof useColumnVisibility>;
  layout: 'table' | 'cards';
  search: RequisitionGroupEditorSearch;
  onSortChange?: (patch: Partial<RequisitionGroupEditorSearch>) => void;
  readOnly: boolean;
  query: string | undefined;
  disabled?: boolean;
  addRef?: Ref<HTMLButtonElement>;
  onAdd?: () => void;
  onQueryChange?: (query: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <DataTableToolbar>
      <div className="w-full @2xl/main:w-72">
        <DataTableSearch
          size="lg"
          disabled={disabled}
          value={query ?? ''}
          placeholder={t('requisition-groups.form.member-search')}
          onValueChange={(q) => onQueryChange?.(q)}
        />
      </div>
      <div className="ms-auto">
        <DataTableViewOptions
          size="lg"
          columns={MEMBER_COLUMNS.map(({ id, labelKey }) => ({ id, label: t(labelKey) }))}
          disabled={disabled}
          layout={layout}
          sort={{
            columns: MEMBER_SORT_COLUMNS.map(({ id, labelKey }) => ({ id, label: t(labelKey) })),
            ...searchSort(search, DEFAULT_MEMBER_SORT, onSortChange ?? noop),
          }}
          visibility={view.visibility}
          onVisibilityChange={view.onVisibilityChange}
          onReset={view.onReset}
        />
      </div>
      {!readOnly && (
        <Button
          data-tour={disabled ? undefined : TOUR_ANCHORS.editorAdd}
          size="lg"
          ref={addRef}
          disabled={disabled}
          variant="outline"
          onClick={onAdd}
        >
          <PlusIcon data-icon="inline-start" />
          {t('requisition-groups.form.add-facility')}
        </Button>
      )}
    </DataTableToolbar>
  );
}

export function MembersFields({
  form,
  readOnly,
  search,
  onSearchChange,
}: {
  form: GroupForm;
  readOnly: boolean;
  search: RequisitionGroupEditorSearch;
  onSearchChange: SearchChange<RequisitionGroupEditorSearch>;
}) {
  const { t } = useTranslation();
  const rows = useStore(form.store, (state) => state.values.members);
  const tableRef = useRef<HTMLDivElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const [adding, setAdding] = useState(false);
  const { measure, view, cards, layout } = useMemberColumnView();
  const page = useMemo(() => memberPage(rows, search), [rows, search]);
  const remove = useCallback(
    (id: string, visible: number) => {
      const index = form.state.values.members.findIndex((item) => item.id === id);
      if (index < 0) return;
      form.removeFieldValue('members', index);
      focusAfterRemove(tableRef.current, visible, addRef.current);
    },
    [form],
  );
  const columns = useMemo(
    () => memberColumns(t, readOnly ? undefined : remove),
    [t, readOnly, remove],
  );
  const { pageStart, searchState } = usePagedTableSearch({
    search,
    defaultSort: DEFAULT_MEMBER_SORT,
    onSearchChange,
    cards,
    page: `${page.page}:${search.size ?? 10}`,
  });
  const table = useTable({
    features: dataTableFeatures,
    columns,
    data: page.data,
    getRowId: (row) => row.id,
    rowCount: page.total,
    manualPagination: true,
    manualSorting: true,
    enableSortingRemoval: false,
    ...searchState,
    state: {
      ...searchState.state,
      pagination: { ...searchState.state.pagination, pageIndex: page.page - 1 },
      columnVisibility: view.visibility,
    },
  });
  useEffect(() => {
    if ((search.page ?? 1) !== page.page)
      onSearchChange({ page: page.page > 1 ? page.page : undefined }, true, { resetScroll: false });
  }, [page.page, search.page, onSearchChange]);
  return (
    <div className="flex flex-col gap-4" ref={measure}>
      <MembersToolbar
        view={view}
        layout={layout}
        search={search}
        onSortChange={(patch) => onSearchChange(patch, false, { resetScroll: false })}
        readOnly={readOnly}
        query={search.q}
        addRef={addRef}
        onAdd={() => setAdding(true)}
        onQueryChange={(q) =>
          onSearchChange({ q: q || undefined, page: undefined }, true, { resetScroll: false })
        }
      />
      {!readOnly && (
        <AddFacilityDialog
          open={adding}
          rows={rows}
          onClose={() => setAdding(false)}
          onAdd={(row) => form.pushFieldValue('members', row)}
        />
      )}
      <div ref={tableRef}>
        <MembersList
          cards={cards}
          table={table}
          listRef={pageStart.ref}
          footer={page.total > 0 && <DataTablePagination table={table} />}
          empty={
            search.q ? (
              <DataTableEmpty
                title={t('requisition-groups.form.no-matches')}
                description={t('requisition-groups.form.no-matches-description')}
                icon={<SearchXIcon />}
                action={
                  <Button
                    variant="destructive"
                    onClick={() => onSearchChange({ q: undefined, page: undefined }, true)}
                  >
                    {t('requisition-groups.form.clear-filter')}
                  </Button>
                }
              />
            ) : (
              <DataTableEmpty
                title={t('requisition-groups.form.no-facilities')}
                description={t(
                  readOnly
                    ? 'requisition-groups.form.no-facilities-view-description'
                    : 'requisition-groups.form.no-facilities-description',
                )}
                icon={<BuildingIcon />}
              />
            )
          }
        />
      </div>
    </div>
  );
}

function MembersList({
  cards,
  table,
  listRef,
  empty,
  footer,
}: {
  cards: boolean;
  table: DataTableInstance<MemberFacility>;
  listRef: Ref<HTMLUListElement>;
  empty: ReactNode;
  footer: ReactNode;
}) {
  if (cards) {
    return (
      <TableCards table={table} title="name" listRef={listRef} empty={empty} footer={footer} />
    );
  }
  return <DataTable table={table} empty={empty} footer={footer} />;
}

export function MembersSkeleton({
  readOnly,
  search,
}: {
  readOnly: boolean;
  search: RequisitionGroupEditorSearch;
}) {
  const { t } = useTranslation();
  const { measure, view, cards, layout } = useMemberColumnView();
  const columns = useMemo(() => memberColumns(t, readOnly ? undefined : () => {}), [t, readOnly]);
  const table = useTable({
    features: dataTableFeatures,
    columns,
    data: [],
    enableSorting: false,
    state: {
      columnVisibility:
        readOnly && cards ? { ...view.visibility, actions: false } : view.visibility,
    },
  });
  return (
    <div className="flex flex-col gap-4" ref={measure}>
      <MembersToolbar
        view={view}
        layout={layout}
        search={search}
        readOnly={readOnly}
        query={search.q}
        disabled
      />
      {cards ? (
        <TableCardsSkeleton table={table} title="name" rowCount={search.size ?? 10} />
      ) : (
        <DataTableSkeleton table={table} rowCount={search.size ?? 10} />
      )}
    </div>
  );
}
