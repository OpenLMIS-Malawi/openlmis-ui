import { useQueryClient } from '@tanstack/react-query';
import { LockOpenIcon } from 'lucide-react';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ListError } from '@/components/app-shell/list-error';
import { QueryBoundary } from '@/components/app-shell/query-boundary';
import { DataTableToolbar } from '@/components/data-table/data-table';
import { DataTableFilters } from '@/components/data-table/data-table-filters-popover';
import { DataTableLabelsProvider } from '@/components/data-table/data-table-labels';
import { DataTableSearch } from '@/components/data-table/data-table-search';
import {
  DataTableSelectionBar,
  SelectionBarLabel,
} from '@/components/data-table/data-table-selection';
import { DataTableViewOptions } from '@/components/data-table/data-table-view-options';
import { Button } from '@/components/ui/button';
import {
  NOTHING_PICKED,
  type Picked,
  useFilterScoped,
} from '@/components/valid-assignments/selection';
import { unlockUsers } from '@/features/users/api/api';
import {
  UnlockConfirmation,
  UnlockResultsDialog,
} from '@/features/users/components/lockouts-dialogs';
import { LockoutsTable, LockoutsTableSkeleton } from '@/features/users/components/lockouts-table';
import {
  LOCKOUTS_FILTERS,
  LOCKOUTS_SORT,
  type LockoutsSearch,
  toLockoutsQuery,
} from '@/features/users/lib/lockouts-search';
import { useCardView } from '@/hooks/use-card-view';
import { useSessionMutation } from '@/hooks/use-session-mutation';
import { apiErrorText } from '@/lib/api-error';
import { queryKeys } from '@/lib/key-factory';
import { requireOnline } from '@/lib/local-data';
import { isOnline, useOnline } from '@/lib/online';
import { reportApiError } from '@/lib/report-error';
import { assertSessionScope, getSessionScope, useSessionScope } from '@/lib/session-scope';
import { type SearchChange, searchSort } from '@/lib/table-search';

const FILTER_LABELS = [
  ['firstName', 'users.form.first-name'],
  ['lastName', 'users.form.last-name'],
  ['email', 'users.email'],
] as const;

const HIDEABLE_COLUMNS = [
  { id: 'email', labelKey: 'users.email' },
  { id: 'lastUnsuccessfulAuthenticationAttemptDate', labelKey: 'users.lockouts.last-attempt' },
] as const;

function filterKey(search: LockoutsSearch) {
  const query = toLockoutsQuery(search);
  return JSON.stringify(LOCKOUTS_FILTERS.map((field) => query[field]));
}

type LockoutsPageProps = {
  search: LockoutsSearch;
  onSearchChange: SearchChange<LockoutsSearch>;
};

export function LockoutsPage(props: LockoutsPageProps) {
  const scope = useSessionScope();
  return <LockoutsContent key={scope} {...props} />;
}

function LockoutsContent({ search, onSearchChange }: LockoutsPageProps) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const online = useOnline();
  const view = useCardView(HIDEABLE_COLUMNS, 'users.lockouts.column-visibility');
  const scope = filterKey(search);
  const [picked, setPicked] = useFilterScoped(scope, NOTHING_PICKED);
  const [confirmation, setConfirmation] = useFilterScoped<Picked | null>(scope, null);
  const list = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const submitting = useRef(false);
  const needsRefresh = useRef(false);
  const unlock = useSessionMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: async (batch: Picked) => {
      const session = getSessionScope();
      requireOnline();
      if (needsRefresh.current) {
        await client.refetchQueries(
          { queryKey: queryKeys.users.lockouts, type: 'active' },
          { throwOnError: true },
        );
        assertSessionScope(session);
        requireOnline();
      }
      needsRefresh.current = true;
      return unlockUsers([...batch.keys()]);
    },
    onSuccess: () => {
      needsRefresh.current = false;
      setConfirmation(null, scope);
      void client.invalidateQueries({ queryKey: queryKeys.users.lockouts });
    },
    onError: (error) => {
      reportApiError(error);
      if (needsRefresh.current)
        void client.invalidateQueries({ queryKey: queryKeys.users.lockouts, refetchType: 'none' });
    },
    onSettled: () => {
      submitting.current = false;
    },
  });
  const result =
    unlock.data && unlock.variables ? { outcome: unlock.data, picked: unlock.variables } : null;
  const query = toLockoutsQuery(search);
  const activeFilters = FILTER_LABELS.filter(([key]) => query[key]).length;
  const setFilter = (key: (typeof LOCKOUTS_FILTERS)[number], value: string) =>
    onSearchChange({ [key]: value || undefined, page: undefined }, true);

  return (
    <DataTableLabelsProvider
      labels={{
        selectRow: (username) => t('users.lockouts.select-user', { username }),
        selectedCount: (count) => t('users.lockouts.selected-count', { count }),
      }}
    >
      <div className="flex flex-col gap-4 lg:gap-6" ref={view.measure}>
        <DataTableToolbar>
          <div className="w-full @2xl/main:w-72">
            <DataTableSearch
              size="lg"
              label={t('users.lockouts.search-by-username')}
              placeholder={t('users.lockouts.search-by-username')}
              value={search.username ?? ''}
              onValueChange={(value) => setFilter('username', value)}
            />
          </div>
          <div className="flex-1 @2xl/main:flex-none">
            <DataTableFilters
              size="lg"
              activeCount={activeFilters}
              onClear={() =>
                onSearchChange(
                  {
                    firstName: undefined,
                    lastName: undefined,
                    email: undefined,
                    page: undefined,
                  },
                  true,
                )
              }
            >
              {FILTER_LABELS.map(([key, label]) => (
                <DataTableSearch
                  key={key}
                  label={t(label)}
                  placeholder={t(label)}
                  value={search[key] ?? ''}
                  onValueChange={(value) => setFilter(key, value)}
                />
              ))}
            </DataTableFilters>
          </div>
          <div className="@2xl/main:ms-auto">
            <DataTableViewOptions
              size="lg"
              layout={view.layout}
              columns={HIDEABLE_COLUMNS.map(({ id, labelKey }) => ({ id, label: t(labelKey) }))}
              visibility={view.columnView.visibility}
              onVisibilityChange={view.columnView.onVisibilityChange}
              onReset={view.columnView.onReset}
              sort={
                view.cards
                  ? {
                      ...searchSort(search, LOCKOUTS_SORT, onSearchChange),
                      columns: [
                        { id: 'firstName', label: t('users.form.first-name') },
                        { id: 'lastName', label: t('users.form.last-name') },
                        { id: 'username', label: t('users.username') },
                      ],
                    }
                  : undefined
              }
            />
          </div>
        </DataTableToolbar>
        <section
          className="outline-none"
          aria-label={t('users.lockouts.tab')}
          ref={list}
          tabIndex={-1}
        >
          <QueryBoundary
            errorComponent={({ error, reset }) => (
              <ListError
                description={t('users.error-description')}
                error={error}
                reset={reset}
                title={t('users.error-title')}
              />
            )}
            pendingFallback={
              <LockoutsTableSkeleton
                cards={view.cards}
                columnVisibility={view.columnView.visibility}
                search={search}
              />
            }
            resetKey={JSON.stringify(query)}
          >
            <LockoutsTable
              cards={view.cards}
              columnVisibility={view.columnView.visibility}
              search={search}
              onSearchChange={onSearchChange}
              picked={picked}
              onPick={(next, rowsSearch) => setPicked(next, filterKey(rowsSearch))}
              selectionDisabled={unlock.isPending || !!result}
            />
          </QueryBoundary>
        </section>
        <DataTableSelectionBar count={picked.size} onClear={() => setPicked(NOTHING_PICKED, scope)}>
          <Button
            aria-label={t('users.lockouts.unlock-selected')}
            disabled={!online || unlock.isPending || !!result}
            onClick={() => {
              unlock.reset();
              setConfirmation(picked, scope);
            }}
            ref={trigger}
            size="sm"
          >
            <LockOpenIcon data-icon="inline-start" />
            <SelectionBarLabel
              full={t('users.lockouts.unlock-selected')}
              short={t('users.lockouts.unlock')}
            />
          </Button>
        </DataTableSelectionBar>
      </div>
      <UnlockConfirmation
        picked={result ? null : confirmation}
        pending={unlock.isPending}
        online={online}
        error={
          unlock.isError
            ? apiErrorText(unlock.error, 'users.lockouts.error-title', t, { write: true })
            : null
        }
        onClose={() => setConfirmation(null, scope)}
        onConfirm={() => {
          if (!confirmation || submitting.current || !isOnline() || !unlock.isCurrent()) return;
          submitting.current = true;
          unlock.mutate(confirmation);
        }}
        trigger={trigger}
      />
      <UnlockResultsDialog
        finalFocus={list}
        result={result}
        onClose={() => {
          setPicked(NOTHING_PICKED, scope);
          unlock.reset();
        }}
      />
    </DataTableLabelsProvider>
  );
}
