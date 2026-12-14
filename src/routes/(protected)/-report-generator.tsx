import type { QueryClient } from '@tanstack/react-query';
import { FileChartColumnIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Workspace,
  WorkspaceContent,
  WorkspaceDescription,
  WorkspaceHeader,
  WorkspaceHeading,
  WorkspaceIcon,
  WorkspaceTitle,
} from '@/components/workspace/workspace';
import { apiBase } from '@/features/reports/api/api';
import {
  reportParameterOptionsOptions,
  reportTemplateOptions,
} from '@/features/reports/api/queries';
import { classifyParameters, isReportChoice } from '@/features/reports/lib/report-parameters';
import { assertSessionScope, getSessionUserId, SessionEndedError } from '@/lib/session-scope';

export async function loadReportGenerator(
  queryClient: QueryClient,
  { module, templateId }: { module: string; templateId: string },
  scope: number,
) {
  const userId = getSessionUserId();
  if (!userId) throw new SessionEndedError();
  const template = await queryClient.ensureQueryData(
    reportTemplateOptions(userId, module, templateId),
  );
  assertSessionScope(scope);
  for (const field of classifyParameters(template.templateParameters, apiBase(), {
    module,
    name: template.name,
  })) {
    if (
      isReportChoice(field) &&
      field.source.type === 'lookup' &&
      field.source.dependencies.length === 0
    )
      queryClient.prefetchQuery(reportParameterOptionsOptions(userId, field.source.lookup, {}));
  }
  return { userId };
}

export function ReportGeneratorWorkspace({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Workspace width="form">
      <WorkspaceHeader>
        <WorkspaceHeading>
          <WorkspaceIcon>
            <FileChartColumnIcon />
          </WorkspaceIcon>
          <WorkspaceTitle>
            {title === undefined ? (
              <span className="block h-5 w-56 max-w-full">
                <Skeleton fill inline />
              </span>
            ) : (
              <bdi>{title}</bdi>
            )}
          </WorkspaceTitle>
          <WorkspaceDescription>{t('reports.generate.description')}</WorkspaceDescription>
        </WorkspaceHeading>
      </WorkspaceHeader>
      <WorkspaceContent>{children}</WorkspaceContent>
    </Workspace>
  );
}

export function ReportGeneratorSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-6">
      {[0, 1, 2].map((line) => (
        <div key={line} className="flex flex-col gap-2">
          <div className="h-4 w-32">
            <Skeleton fill />
          </div>
          <div className="h-9">
            <Skeleton fill />
          </div>
        </div>
      ))}
      <div className="h-9 w-full @xl/main:ms-auto @xl/main:w-32">
        <Skeleton fill />
      </div>
    </div>
  );
}
