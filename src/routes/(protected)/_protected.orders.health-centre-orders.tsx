import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, type ErrorComponentProps, Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ErrorFallback } from '@/components/app-shell/error-fallback';
import { Button } from '@/components/ui/button';
import { requireRouteRights } from '@/features/auth/lib/access';
import { reportTemplateOptions } from '@/features/reports/api/queries';
import { ReportParametersForm } from '@/features/reports/components/report-parameters-form';
import { MALAWI_REPORTS } from '@/lib/malawi-reports';
import { RIGHTS } from '@/lib/rights';
import { assertSessionScope, getSessionScope } from '@/lib/session-scope';
import {
  loadReportGenerator,
  ReportGeneratorSkeleton,
  ReportGeneratorWorkspace,
} from '@/routes/(protected)/-report-generator';

const report = MALAWI_REPORTS.healthCentreOrders;

export const Route = createFileRoute('/(protected)/_protected/orders/health-centre-orders')({
  staticData: { rights: [RIGHTS.ordersView] },
  loader: async ({ route, context: { queryClient } }) => {
    const scope = getSessionScope();
    await requireRouteRights(queryClient, route);
    assertSessionScope(scope);
    return loadReportGenerator(queryClient, report, scope);
  },
  pendingComponent: HealthCentreOrdersPending,
  errorComponent: HealthCentreOrdersError,
  component: HealthCentreOrders,
});

function HealthCentreOrders() {
  const { t } = useTranslation();
  const { userId } = Route.useLoaderData();
  const { data: template } = useSuspenseQuery(
    reportTemplateOptions(userId, report.module, report.templateId),
  );
  return (
    <ReportGeneratorWorkspace title={t('nav.orders.health-centre-orders')}>
      <div className="flex flex-col gap-5">
        <h2 className="font-heading font-semibold text-lg">
          <bdi>{template.name}</bdi>
        </h2>
        <ReportParametersForm template={template} module={report.module} userId={userId} />
      </div>
    </ReportGeneratorWorkspace>
  );
}

function HealthCentreOrdersPending() {
  const { t } = useTranslation();
  return (
    <ReportGeneratorWorkspace title={t('nav.orders.health-centre-orders')}>
      <ReportGeneratorSkeleton />
    </ReportGeneratorWorkspace>
  );
}

function HealthCentreOrdersError(props: ErrorComponentProps) {
  const { t } = useTranslation();
  return (
    <ErrorFallback
      {...props}
      title={t('reports.generate.load-error-title')}
      description={t('reports.generate.load-error-description')}
      back={
        <Button nativeButton={false} render={<Link to="/orders/view" />} size="lg">
          {t('nav.orders.view')}
        </Button>
      }
    />
  );
}
