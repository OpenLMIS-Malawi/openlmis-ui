import type { ParseKeys } from 'i18next';
import type { TourLegendItem } from '@/features/onboarding/lib/types';
import { REQUISITION_STATUS, type RequisitionStatus } from '@/lib/requisition-status';

const STATUS_TEXT = {
  INITIATED: 'onboarding.requisitions-status.initiated',
  REJECTED: 'onboarding.requisitions-status.rejected',
  SUBMITTED: 'onboarding.requisitions-status.submitted',
  AUTHORIZED: 'onboarding.requisitions-status.authorized',
  IN_APPROVAL: 'onboarding.requisitions-status.in-approval',
  APPROVED: 'onboarding.requisitions-status.approved',
  RELEASED: 'onboarding.requisitions-status.released',
  RELEASED_WITHOUT_ORDER: 'onboarding.requisitions-status.released-without-order',
  SKIPPED: 'onboarding.requisitions-status.skipped',
} satisfies Record<RequisitionStatus, ParseKeys>;

/** Status badges drawn as the requisition screens draw them. */
export const requisitionStatusLegend = (statuses: readonly RequisitionStatus[]): TourLegendItem[] =>
  statuses.map((status) => {
    const { labelKey, tone, icon } = REQUISITION_STATUS[status];
    return { label: labelKey, text: STATUS_TEXT[status], tone, icon };
  });
