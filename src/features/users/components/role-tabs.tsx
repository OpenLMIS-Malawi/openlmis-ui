import { useQuery } from '@tanstack/react-query';
import type { ParseKeys } from 'i18next';
import { PlusIcon } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadError } from '@/components/app-shell/load-error';
import { QueryBoundary } from '@/components/app-shell/query-boundary';
import { Block } from '@/components/app-shell/skeleton-block';
import { DataTableToolbar } from '@/components/data-table/data-table';
import { DataTableSelectFilter } from '@/components/data-table/data-table-filters';
import { DataTableFilters } from '@/components/data-table/data-table-filters-popover';
import { DataTableSearch } from '@/components/data-table/data-table-search';
import { DataTableViewOptions } from '@/components/data-table/data-table-view-options';
import { ErrorAlert, RetryButton } from '@/components/display/dialog-parts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { programsOptions, rolesOptions } from '@/features/reference-data/api/queries';
import { programName } from '@/features/reference-data/lib/programs';
import {
  RoleAssignmentsTable,
  RoleAssignmentsTableSkeleton,
} from '@/features/users/components/role-assignments-table';
import {
  assignmentKey,
  assignmentType,
  countByType,
  ROLE_TABS,
  type RoleRow,
  type RoleTab,
  toRoleRows,
} from '@/features/users/lib/role-assignments';
import {
  DEFAULT_ROLES_SORT,
  type RolesTableSearch,
  supportsRoleBulkRemoval,
  TAB_RESET,
} from '@/features/users/lib/roles-search';
import { useRoleLookups } from '@/features/users/lib/use-role-lookups';
import { useCardLayout } from '@/hooks/use-card-view';
import { type SearchChange, searchSort } from '@/lib/table-search';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';
import type { RoleAssignment } from '@/lib/user-types';
import { cn } from '@/lib/utils';

type RoleTabsProps = {
  tab: RoleTab;
  draft: RoleAssignment[];
  saved: RoleAssignment[];
  homeFacilityId: string | null | undefined;
  search: RolesTableSearch;
  onSearchChange: SearchChange<RolesTableSearch>;
  /** Both left out where the roles are only shown, e.g. on the user's own profile. */
  onAdd?: () => void;
  onRemove?: (row: RoleRow) => void;
  onRemoveSelected?: (keys: ReadonlySet<string>) => void;
};

const SORT_COLUMNS: Record<RoleTab['type'], readonly { id: string; labelKey: ParseKeys }[]> = {
  SUPERVISION: [
    { id: 'program', labelKey: 'users.roles.column.program' },
    { id: 'node', labelKey: 'users.roles.column.node' },
    { id: 'role', labelKey: 'users.roles.column.role' },
  ],
  ORDER_FULFILLMENT: [
    { id: 'facility', labelKey: 'users.roles.column.facility' },
    { id: 'role', labelKey: 'users.roles.column.role' },
  ],
  REPORTS: [{ id: 'role', labelKey: 'users.roles.column.role' }],
  GENERAL_ADMIN: [{ id: 'role', labelKey: 'users.roles.column.role' }],
};

const noop = () => {};

const SEARCH_WIDTH = 'min-w-0 flex-1 @xl/main:w-72 @xl/main:flex-none';

export function RoleTabs({ tab, draft, search, onSearchChange, ...props }: RoleTabsProps) {
  const { t } = useTranslation();
  const { measure, cards } = useCardLayout<HTMLDivElement>();
  // Counted once the roles are known, since a role's type decides its tab.
  const { data: roles } = useQuery(rolesOptions());
  const rolesById = useMemo(() => new Map(roles?.map((role) => [role.id, role])), [roles]);
  const counts = useMemo(() => roles && countByType(draft, rolesById), [draft, roles, rolesById]);
  const filterable = !!props.onRemoveSelected && supportsRoleBulkRemoval(tab);
  const filterPrograms = filterable && tab.type === 'SUPERVISION';
  const { data: programs } = useQuery({ ...programsOptions(), enabled: filterPrograms });
  const roleOptions = useMemo(() => {
    if (!filterable) return [];
    const ids = new Set(
      draft
        .filter((assignment) => assignmentType(assignment, rolesById) === tab.type)
        .map(({ roleId }) => roleId),
    );
    if (search.roleId) ids.add(search.roleId);
    return [...ids]
      .map((value) => ({ value, label: rolesById.get(value)?.name ?? value }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [draft, filterable, rolesById, search.roleId, tab.type]);
  const programOptions = useMemo(
    () =>
      (programs ?? [])
        .map((program) => ({ value: program.id, label: programName(program) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [programs],
  );

  return (
    <div ref={measure}>
      <Tabs
        spacing="page"
        onValueChange={(value: RoleTab['id']) =>
          onSearchChange({ ...TAB_RESET, tab: value === 'supervision' ? undefined : value })
        }
        value={tab.id}
      >
        {/* A size container, so the tabs go two by two when four do not fit in a row. */}
        <div className="@container" data-tour={TOUR_ANCHORS.roleTypes}>
          <TabsList
            aria-label={t('users.roles.tabs-label')}
            data-tour={TOUR_ANCHORS.editorTabs}
            size="lg"
            wrap
          >
            {ROLE_TABS.map((item) => (
              <TabsTrigger key={item.id} value={item.id}>
                {t(item.labelKey)}
                {counts && <Badge variant="secondary">{counts[item.type]}</Badge>}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {ROLE_TABS.map((item) => (
          <TabsContent key={item.id} value={item.id}>
            {item.id === tab.id && (
              <div className="flex flex-col gap-4">
                <DataTableToolbar>
                  <div className={cards ? 'w-full' : SEARCH_WIDTH}>
                    <DataTableSearch
                      size="lg"
                      label={t('users.roles.search-label')}
                      onValueChange={(q) => onSearchChange({ q, page: undefined }, true)}
                      placeholder={t('users.roles.search')}
                      value={search.q ?? ''}
                    />
                  </div>
                  {filterable && (
                    <div className="flex-1 @2xl/main:flex-none">
                      <DataTableFilters
                        size="lg"
                        activeCount={
                          Number(!!search.roleId) + Number(filterPrograms && !!search.programId)
                        }
                        onClear={() =>
                          onSearchChange(
                            { roleId: undefined, programId: undefined, page: undefined },
                            true,
                          )
                        }
                      >
                        <DataTableSelectFilter
                          label={t('users.roles.column.role')}
                          onValueChange={(roleId) =>
                            onSearchChange({ roleId: roleId || undefined, page: undefined }, true)
                          }
                          options={roleOptions}
                          value={search.roleId ?? ''}
                        />
                        {filterPrograms && (
                          <DataTableSelectFilter
                            label={t('users.roles.column.program')}
                            onValueChange={(programId) =>
                              onSearchChange(
                                { programId: programId || undefined, page: undefined },
                                true,
                              )
                            }
                            options={programOptions}
                            value={search.programId ?? ''}
                          />
                        )}
                      </DataTableFilters>
                    </div>
                  )}
                  {cards && (
                    <div className="ms-auto">
                      <DataTableViewOptions
                        size="lg"
                        layout="cards"
                        sort={{
                          columns: SORT_COLUMNS[item.type].map(({ id, labelKey }) => ({
                            id,
                            label: t(labelKey),
                          })),
                          ...searchSort<RolesTableSearch>(search, DEFAULT_ROLES_SORT, (patch) =>
                            onSearchChange(patch),
                          ),
                        }}
                      />
                    </div>
                  )}
                  {props.onAdd && (
                    <div className={cards ? undefined : 'ms-auto'}>
                      <Button
                        size="lg"
                        data-add-role
                        data-tour={TOUR_ANCHORS.editorAdd}
                        onClick={props.onAdd}
                      >
                        <PlusIcon data-icon="inline-start" />
                        {t('users.roles.add')}
                      </Button>
                    </div>
                  )}
                </DataTableToolbar>
                <QueryBoundary
                  errorComponent={({ error, reset }) => (
                    <LoadError
                      description={t('users.roles.error-description')}
                      error={error}
                      reset={reset}
                      title={t('users.roles.error-title')}
                    />
                  )}
                  pendingFallback={
                    <RoleAssignmentsTableSkeleton
                      cards={cards}
                      onRemove={props.onRemove}
                      onRemoveSelected={props.onRemoveSelected}
                      search={search}
                      tab={item}
                    />
                  }
                  resetKey={item.id}
                >
                  <TabTable
                    cards={cards}
                    draft={draft}
                    onSearchChange={onSearchChange}
                    search={search}
                    tab={item}
                    {...props}
                  />
                </QueryBoundary>
              </div>
            )}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

type RoleTabsSkeletonProps = Pick<RoleTabsProps, 'tab' | 'search'> & {
  /** Holds the places of Add Role and each row's actions, where the roles can be changed. */
  editable?: boolean;
};

/** The tabs while the user loads: the real tab list, with placeholders for the toolbar and rows. */
export function RoleTabsSkeleton({ tab, search, editable = false }: RoleTabsSkeletonProps) {
  const { t } = useTranslation();
  const { measure, cards } = useCardLayout<HTMLDivElement>();
  return (
    <div aria-busy ref={measure}>
      <Tabs spacing="page" value={tab.id}>
        <div className="@container">
          <TabsList aria-label={t('users.roles.tabs-label')} size="lg" wrap>
            {ROLE_TABS.map((item) => (
              <TabsTrigger key={item.id} value={item.id}>
                {t(item.labelKey)}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent value={tab.id}>
          <div className="flex flex-col gap-4">
            <DataTableToolbar>
              <div className={cards ? 'w-full' : SEARCH_WIDTH}>
                <Block className="h-9 w-full" />
              </div>
              {editable && supportsRoleBulkRemoval(tab) && <Block className="h-9 w-20" />}
              {cards && <Block className="ms-auto h-9 w-20" />}
              {editable && <Block className={cn('h-9 w-28', !cards && 'ms-auto')} />}
            </DataTableToolbar>
            <RoleAssignmentsTableSkeleton
              cards={cards}
              onRemove={editable ? noop : undefined}
              onRemoveSelected={editable ? noop : undefined}
              search={search}
              tab={tab}
            />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function TabTable({
  draft,
  saved,
  homeFacilityId,
  tab,
  ...props
}: RoleTabsProps & { cards: boolean }) {
  const { t } = useTranslation();
  const { lookups, status, retry } = useRoleLookups();
  const savedKeys = useMemo(() => new Set(saved.map(assignmentKey)), [saved]);
  const rows = useMemo(
    () => toRoleRows(draft, tab.type, { lookups, savedKeys, homeFacilityId }),
    [draft, tab.type, lookups, savedKeys, homeFacilityId],
  );
  const failed = status.nodes === 'failed' || status.facilities === 'failed';

  return (
    <>
      {failed && (
        <ErrorAlert
          action={<RetryButton onClick={retry} />}
          description={t('users.roles.names-error-description')}
          title={t('users.roles.names-error-title')}
        />
      )}
      <RoleAssignmentsTable rows={rows} status={status} tab={tab} {...props} />
    </>
  );
}
