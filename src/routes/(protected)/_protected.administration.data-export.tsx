import { createFileRoute } from '@tanstack/react-router';
import { DownloadIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import { Workspace, WorkspaceContent, WorkspaceFooter } from '@/components/workspace/workspace';
import { requireRouteRights } from '@/features/auth/lib/access';
import { RIGHTS } from '@/features/auth/lib/rights';
import {
  DataExportForm,
  DataExportHeader,
} from '@/features/data-export/components/data-export-form';

export const Route = createFileRoute('/(protected)/_protected/administration/data-export')({
  staticData: { rights: [RIGHTS.dataExport] },
  loader: ({ route, context: { queryClient } }) =>
    requireRouteRights(queryClient, route).then(({ rights }) => rights),
  pendingComponent: DataExportPending,
  component: DataExportForm,
});

function DataExportPending() {
  const { t } = useTranslation();
  return (
    <>
      <Workspace width="form">
        <DataExportHeader />
        <WorkspaceContent>
          <FieldGroup aria-busy>
            {[t('data-export.type'), t('data-export.data')].map((label) => (
              <div className="flex flex-col gap-2" key={label}>
                <span className="font-medium text-sm">{label}</span>
                <div className="h-9">
                  <Skeleton fill />
                </div>
              </div>
            ))}
          </FieldGroup>
        </WorkspaceContent>
      </Workspace>
      <WorkspaceFooter width="form">
        <span />
        <Button size="lg" disabled>
          <DownloadIcon data-icon="inline-start" />
          {t('data-export.export')}
        </Button>
      </WorkspaceFooter>
    </>
  );
}
