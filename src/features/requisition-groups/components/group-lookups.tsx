import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { LookupBoundary } from '@/components/display/dialog-parts';
import {
  minimalFacilitiesOptions,
  processingSchedulesOptions,
  programsOptions,
  supervisoryNodesOptions,
} from '@/features/reference-data/api/queries';

export const REQUISITION_GROUP_LOOKUPS = {
  nodes: supervisoryNodesOptions(),
  programs: programsOptions(),
  schedules: processingSchedulesOptions(),
  facilities: minimalFacilitiesOptions(),
};

export function LookupField(props: { label: string; required?: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <LookupBoundary
      errorTitle={t('requisition-groups.form.load-error-title')}
      errorDescription={t('requisition-groups.form.load-error-description')}
      {...props}
    />
  );
}
