import { createFileRoute } from '@tanstack/react-router';
import { DownloadIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { FieldSkeleton } from '@/components/display/dialog-parts';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Workspace, WorkspaceContent, WorkspaceFooter } from '@/components/workspace/workspace';
import { requireRouteRights } from '@/features/auth/lib/access';
import { RIGHTS } from '@/features/auth/lib/rights';
import {
  DataExportForm,
  DataExportHeader,
} from '@/features/data-export/components/data-export-form';

export const Route = createFileRoute('/(protected)/_protected/administration/data-export')({
  staticData: { rights: [RIGHTS.dataExport] },
  loader: async ({ route, context: { queryClient } }) => {
    const { rights } = await requireRouteRights(queryClient, route);
    return rights;
  },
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
          <FieldGroup>
            <FieldSkeleton label={t('data-export.type')} required size="lg" />
            <FieldSkeleton
              label={t('data-export.data')}
              required
              size="lg"
              description={t('data-export.data-description', {
                mapping: '_mapping.csv',
                identifier: 'orderableIdentifier.csv',
              })}
            />
          </FieldGroup>
        </WorkspaceContent>
      </Workspace>
      <WorkspaceFooter width="form">
        <p className="min-w-0 flex-1 text-muted-foreground text-sm">
          {t('data-export.incomplete')}
        </p>
        <Button size="lg" disabled>
          <DownloadIcon data-icon="inline-start" />
          {t('data-export.export')}
        </Button>
      </WorkspaceFooter>
    </>
  );
}
