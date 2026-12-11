import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, type ErrorComponentProps, Link, notFound } from '@tanstack/react-router';
import { SearchXIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ErrorFallback } from '@/components/app-shell/error-fallback';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Workspace, WorkspaceContent } from '@/components/workspace/workspace';
import { requireRouteRights } from '@/features/auth/lib/access';
import { reportTemplateOptions } from '@/features/reports/api/queries';
import { ReportParametersForm } from '@/features/reports/components/report-parameters-form';
import { isNotFound } from '@/lib/http';
import { RIGHTS } from '@/lib/rights';
import { getReportingModules } from '@/lib/runtime-config';
import { assertSessionScope, getSessionScope } from '@/lib/session-scope';
import {
  loadReportGenerator,
  ReportGeneratorSkeleton,
  ReportGeneratorWorkspace,
} from '@/routes/(protected)/-report-generator';

export const Route = createFileRoute('/(protected)/_protected/reports_/$module/$reportId/generate')(
  {
    staticData: { rights: [RIGHTS.reportsView], crumbKey: 'reports.generate.crumb' },
    loader: async ({ route, context: { queryClient }, params: { module, reportId } }) => {
      const scope = getSessionScope();
      await requireRouteRights(queryClient, route);
      assertSessionScope(scope);
      if (!getReportingModules().includes(module)) throw notFound();
      return loadReportGenerator(queryClient, { module, templateId: reportId }, scope);
    },
    pendingComponent: GenerateReportPending,
    errorComponent: GenerateReportError,
    notFoundComponent: ReportNotFound,
    component: GenerateReportPage,
  },
);

function GenerateReportPage() {
  const { module, reportId } = Route.useParams();
  const { userId } = Route.useLoaderData();
  const { data: template } = useSuspenseQuery(reportTemplateOptions(userId, module, reportId));
  return (
    <ReportGeneratorWorkspace title={template.name}>
      <ReportParametersForm
        key={`${module}/${reportId}`}
        template={template}
        module={module}
        userId={userId}
      />
    </ReportGeneratorWorkspace>
  );
}

function GenerateReportPending() {
  return (
    <ReportGeneratorWorkspace>
      <ReportGeneratorSkeleton />
    </ReportGeneratorWorkspace>
  );
}

function ReportNotFound() {
  const { t } = useTranslation();
  return (
    <Workspace width="form">
      <WorkspaceContent>
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchXIcon />
            </EmptyMedia>
            <EmptyTitle>{t('reports.generate.not-found-title')}</EmptyTitle>
            <EmptyDescription>{t('reports.generate.not-found-description')}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button nativeButton={false} render={<Link to="/reports" />} variant="outline">
              {t('reports.generate.back')}
            </Button>
          </EmptyContent>
        </Empty>
      </WorkspaceContent>
    </Workspace>
  );
}

function GenerateReportError(props: ErrorComponentProps) {
  const { t } = useTranslation();
  if (isNotFound(props.error)) return <ReportNotFound />;
  return (
    <ErrorFallback
      {...props}
      title={t('reports.generate.load-error-title')}
      description={t('reports.generate.load-error-description')}
    />
  );
}
