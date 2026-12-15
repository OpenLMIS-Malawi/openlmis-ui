import { createFileRoute } from '@tanstack/react-router';
import { BookOpenIcon, FileSpreadsheetIcon } from 'lucide-react';
import { type ReactNode, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { CsvTransfer, CsvTransferSkeleton } from '@/components/file-transfer/csv-transfer';
import {
  CLOSED_INSTRUCTIONS,
  type InstructionsSearch,
  instructionsSearchSchema,
  TransferInstructionsDialog,
} from '@/components/file-transfer/transfer-instructions-dialog';
import type { CsvTransferCopy } from '@/components/file-transfer/types';
import { Button } from '@/components/ui/button';
import {
  Workspace,
  WorkspaceActions,
  WorkspaceContent,
  WorkspaceDescription,
  WorkspaceHeader,
  WorkspaceHeading,
  WorkspaceIcon,
  WorkspaceTitle,
} from '@/components/workspace/workspace';
import { requireRouteRights } from '@/features/auth/lib/access';
import { RIGHTS } from '@/features/auth/lib/rights';
import { IDEAL_STOCK_AMOUNTS_API } from '@/features/ideal-stock-amounts/api/api';
import { useSearchNavigation } from '@/hooks/use-search-navigation';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

export const Route = createFileRoute('/(protected)/_protected/administration/ideal-stock-amounts')({
  staticData: { rights: [RIGHTS.systemIdealStockAmountsManage] },
  validateSearch: instructionsSearchSchema,
  loader: async ({ route, context: { queryClient } }) => {
    const { rights } = await requireRouteRights(queryClient, route);
    return rights;
  },
  pendingComponent: IdealStockAmountsPagePending,
  component: IdealStockAmountsPage,
});

function useIdealStockAmountsCopy(): CsvTransferCopy {
  const { t } = useTranslation();
  return {
    exportLabel: t('ideal-stock-amounts.export-label'),
    uploadLabel: t('ideal-stock-amounts.upload-label'),
    uploadError: t('ideal-stock-amounts.upload-error'),
  };
}

function IdealStockAmountsHeader({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <WorkspaceHeader>
      <WorkspaceHeading>
        <WorkspaceIcon>
          <FileSpreadsheetIcon />
        </WorkspaceIcon>
        <WorkspaceTitle>{t('ideal-stock-amounts.title')}</WorkspaceTitle>
        <WorkspaceDescription>{t('ideal-stock-amounts.description')}</WorkspaceDescription>
      </WorkspaceHeading>
      <WorkspaceActions>{children}</WorkspaceActions>
    </WorkspaceHeader>
  );
}

function IdealStockAmountsPage() {
  const { t } = useTranslation();
  const copy = useIdealStockAmountsCopy();
  const instructions = Route.useSearch({ select: (search) => search.instructions });
  const { openDialog, closeDialog } = useSearchNavigation<InstructionsSearch>(CLOSED_INSTRUCTIONS);
  const instructionsButton = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Workspace width="narrow">
        <IdealStockAmountsHeader>
          <Button
            data-tour={TOUR_ANCHORS.csvInstructions}
            onClick={() => void openDialog({ instructions: true })}
            ref={instructionsButton}
            size="lg"
            variant="outline"
          >
            <BookOpenIcon data-icon="inline-start" />
            {t('file-transfer.instructions-label')}
          </Button>
        </IdealStockAmountsHeader>
        <WorkspaceContent>
          <CsvTransfer api={IDEAL_STOCK_AMOUNTS_API} copy={copy} />
        </WorkspaceContent>
      </Workspace>
      <TransferInstructionsDialog
        finalFocus={instructionsButton}
        note={t('ideal-stock-amounts.instructions-note')}
        onClose={closeDialog}
        open={Boolean(instructions)}
        steps={{
          export: t('ideal-stock-amounts.instructions-export'),
          edit: t('ideal-stock-amounts.instructions-edit'),
        }}
      />
    </>
  );
}

function IdealStockAmountsPagePending() {
  const { t } = useTranslation();
  const copy = useIdealStockAmountsCopy();
  return (
    <Workspace width="narrow">
      <IdealStockAmountsHeader>
        <Button disabled size="lg" variant="outline">
          <BookOpenIcon data-icon="inline-start" />
          {t('file-transfer.instructions-label')}
        </Button>
      </IdealStockAmountsHeader>
      <WorkspaceContent>
        <CsvTransferSkeleton copy={copy} />
      </WorkspaceContent>
    </Workspace>
  );
}
