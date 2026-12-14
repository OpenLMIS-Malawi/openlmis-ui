import { createFileRoute } from '@tanstack/react-router';
import { deploymentTimeZoneOptions } from '@/features/reference-data/api/queries';
import { lockoutsOptions } from '@/features/users/api/queries';
import { LockoutsPage } from '@/features/users/components/lockouts-page';
import { LockoutsTableSkeleton } from '@/features/users/components/lockouts-table';
import {
  type LockoutsSearch,
  lockoutsSearchSchema,
  toLockoutsQuery,
} from '@/features/users/lib/lockouts-search';
import { useCardLayout } from '@/hooks/use-card-view';
import { useSearchNavigation } from '@/hooks/use-search-navigation';

export const Route = createFileRoute(
  '/(protected)/_protected/administration/_users/users_/lockouts',
)({
  staticData: { crumbKey: 'users.lockouts.tab' },
  validateSearch: lockoutsSearchSchema,
  loaderDeps: ({ search }) => toLockoutsQuery(search),
  loader: ({ context: { queryClient }, deps }) => {
    void queryClient.prefetchQuery(lockoutsOptions(deps));
    void queryClient.prefetchQuery(deploymentTimeZoneOptions());
  },
  pendingComponent: LockoutsPending,
  component: LockoutsRoutePage,
});

function LockoutsRoutePage() {
  const search = Route.useSearch({ structuralSharing: true });
  const { updateSearch } = useSearchNavigation<LockoutsSearch>({});
  return <LockoutsPage search={search} onSearchChange={updateSearch} />;
}

function LockoutsPending() {
  const search = Route.useSearch();
  const { cards, measure } = useCardLayout<HTMLDivElement>();
  return (
    <div ref={measure}>
      <LockoutsTableSkeleton cards={cards} search={search} />
    </div>
  );
}
