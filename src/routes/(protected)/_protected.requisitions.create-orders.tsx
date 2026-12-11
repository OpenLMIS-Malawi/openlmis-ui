import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, type ErrorComponentProps, notFound } from '@tanstack/react-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ListError } from '@/components/app-shell/list-error';
import { QueryBoundary } from '@/components/app-shell/query-boundary';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Workspace,
  WorkspaceContent,
  WorkspaceDescription,
  WorkspaceHeader,
  WorkspaceHeading,
  WorkspaceTitle,
} from '@/components/workspace/workspace';
import { permissionsOptions } from '@/features/auth/api/queries';
import { requireRouteRights } from '@/features/auth/lib/access';
import { CreateOrderForm } from '@/features/orders/components/create-order-form';
import { canReadOrders, requestingFacilities } from '@/features/orders/lib/supplying-facilities';
import {
  minimalFacilitiesOptions,
  userProgramsOptions,
} from '@/features/reference-data/api/queries';
import { getFlag } from '@/lib/feature-flags';
import { RIGHTS } from '@/lib/rights';
import { getSessionUserId } from '@/lib/session-scope';

export const Route = createFileRoute('/(protected)/_protected/requisitions/create-orders')({
  staticData: { rights: [RIGHTS.orderCreate] },
  loader: async ({ route, context: { queryClient } }) => {
    if (!getFlag('SHOW_REQUISITION_LESS_ORDER')) throw notFound();
    await requireRouteRights(queryClient, route);
    const userId = getSessionUserId() ?? '';
    queryClient.prefetchQuery(userProgramsOptions(userId));
    queryClient.prefetchQuery(minimalFacilitiesOptions());
    return { userId };
  },
  component: Page,
});
function Page() {
  const { t } = useTranslation();
  return (
    <Workspace width="form">
      <WorkspaceHeader>
        <WorkspaceHeading>
          <WorkspaceTitle>{t('orders.create.title')}</WorkspaceTitle>
          <WorkspaceDescription>{t('orders.create.description')}</WorkspaceDescription>
        </WorkspaceHeading>
      </WorkspaceHeader>
      <WorkspaceContent>
        <QueryBoundary
          resetKey="create-orders"
          errorComponent={CreateError}
          pendingFallback={<CreatePending />}
        >
          <Content />
        </QueryBoundary>
      </WorkspaceContent>
    </Workspace>
  );
}
function CreatePending() {
  const { t } = useTranslation();
  return (
    <>
      <div className="min-w-0">
        <Field>
          <FieldLabel>{t('orders.create.program')}</FieldLabel>
          <div aria-busy className="h-9">
            <Skeleton fill />
          </div>
        </Field>
      </div>
      <Field>
        <FieldLabel>{t('orders.create.requesting-facility')}</FieldLabel>
        <div className="h-9">
          <Skeleton fill />
        </div>
      </Field>
      <div className="min-w-0">
        <Field>
          <FieldLabel>{t('orders.create.supplying-facility')}</FieldLabel>
          <div className="h-9">
            <Skeleton fill />
          </div>
        </Field>
      </div>
      <div className="flex justify-end">
        <Button size="lg" disabled>
          {t('orders.create.create')}
        </Button>
      </div>
    </>
  );
}

function Content() {
  const { userId } = Route.useLoaderData();
  const navigate = Route.useNavigate();
  const { data: permissions } = useSuspenseQuery(permissionsOptions(userId));
  const { data: facilities = [], isPending } = useQuery({
    ...minimalFacilitiesOptions(),
    throwOnError: true,
  });
  const requesting = useMemo(
    () => requestingFacilities(permissions, facilities),
    [permissions, facilities],
  );
  return (
    <CreateOrderForm
      userId={userId}
      facilitiesPending={isPending}
      facilities={facilities}
      requesting={requesting}
      canRead={(program, supplier, ids) => canReadOrders(permissions, program, supplier, ids)}
      onCreated={(ids) =>
        navigate({
          to: '/requisitions/create-orders/$orderIds',
          params: { orderIds: ids.join(',') },
        })
      }
    />
  );
}

function CreateError(props: ErrorComponentProps) {
  const { t } = useTranslation();
  return (
    <ListError
      {...props}
      title={t('orders.create.title')}
      description={t('orders.create.description')}
    />
  );
}
