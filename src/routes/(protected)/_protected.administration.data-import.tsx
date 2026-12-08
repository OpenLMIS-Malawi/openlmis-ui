import { createFileRoute } from '@tanstack/react-router';
import { UploadIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { FieldSkeleton } from '@/components/display/dialog-parts';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Workspace, WorkspaceContent, WorkspaceFooter } from '@/components/workspace/workspace';
import { requireRouteRights } from '@/features/auth/lib/access';
import { RIGHTS } from '@/features/auth/lib/rights';
import {
  DataImportForm,
  DataImportHeader,
  RolesWarning,
} from '@/features/data-import/components/data-import-form';

export const Route = createFileRoute('/(protected)/_protected/administration/data-import')({
  staticData: { rights: [RIGHTS.dataImport] },
  loader: async ({ route, context: { queryClient } }) => {
    const { rights } = await requireRouteRights(queryClient, route);
    return rights;
  },
  pendingComponent: DataImportPending,
  component: DataImportForm,
});

function DataImportPending() {
  const { t } = useTranslation();
  return (
    <>
      <Workspace width="form">
        <DataImportHeader />
        <WorkspaceContent>
          <FieldGroup>
            <FieldSkeleton label={t('data-import.type')} required size="lg" />
            <RolesWarning />
            <FieldSkeleton label={t('data-import.zip-file')} required size="lg" />
          </FieldGroup>
        </WorkspaceContent>
      </Workspace>
      <WorkspaceFooter width="form">
        <p className="min-w-0 flex-1 text-muted-foreground text-sm">
          {t('data-import.incomplete')}
        </p>
        <Button size="lg" disabled>
          <UploadIcon data-icon="inline-start" />
          {t('data-import.import')}
        </Button>
      </WorkspaceFooter>
    </>
  );
}
