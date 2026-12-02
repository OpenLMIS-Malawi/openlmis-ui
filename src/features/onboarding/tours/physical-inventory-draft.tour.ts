import type { Tour } from '@/features/onboarding/lib/types';
import { viewMenuStep } from '@/features/onboarding/tours/list-steps';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

// The grid fills the screen, so the tooltip hangs from the toolbar just above it.
const ON_LINES = {
  anchor: TOUR_ANCHORS.physicalInventoryAdd,
  spotlight: TOUR_ANCHORS.physicalInventoryLines,
} as const;

export const physicalInventoryDraftTour: Tour = {
  id: 'physical-inventory-draft',
  routeIds: ['/(protected)/_protected/stock-management/physical-inventory_/$programId'],
  steps: [
    {
      anchor: TOUR_ANCHORS.physicalInventoryProgress,
      title: 'onboarding.physical-inventory-draft.progress.title',
      content: 'onboarding.physical-inventory-draft.progress.content',
    },
    {
      anchor: TOUR_ANCHORS.listFilters,
      title: 'onboarding.physical-inventory-draft.filters.title',
      content: 'onboarding.physical-inventory-draft.filters.content',
      points: ['onboarding.physical-inventory-draft.filters.inactive'],
    },
    {
      anchor: TOUR_ANCHORS.physicalInventorySaved,
      title: 'onboarding.physical-inventory-draft.saved.title',
      content: 'onboarding.physical-inventory-draft.saved.content',
      points: [
        'onboarding.draft-status.saved',
        'onboarding.draft-status.saving',
        'onboarding.draft-status.failed',
        'onboarding.physical-inventory-draft.saved.server',
      ],
    },
    {
      anchor: TOUR_ANCHORS.physicalInventoryUnit,
      title: 'onboarding.physical-inventory-draft.unit.title',
      content: 'onboarding.physical-inventory-draft.unit.content',
    },
    viewMenuStep,
    {
      anchor: TOUR_ANCHORS.physicalInventoryAdd,
      title: 'onboarding.physical-inventory-draft.add.title',
      content: 'onboarding.physical-inventory-draft.add.content',
    },
    {
      ...ON_LINES,
      title: 'onboarding.physical-inventory-draft.lines.title',
      content: 'onboarding.physical-inventory-draft.lines.content',
      points: [
        'onboarding.physical-inventory-draft.lines.expected',
        'onboarding.physical-inventory-draft.lines.vvm',
        'onboarding.physical-inventory-draft.lines.remove',
      ],
      column: 'physical-inventory.current-stock',
      placement: 'inline-start',
    },
    {
      ...ON_LINES,
      title: 'onboarding.physical-inventory-draft.reasons.title',
      content: 'onboarding.physical-inventory-draft.reasons.content',
      points: [
        'onboarding.physical-inventory-draft.reasons.start',
        'onboarding.physical-inventory-draft.reasons.add',
        'onboarding.physical-inventory-draft.reasons.missing',
        'onboarding.physical-inventory-draft.reasons.extra',
      ],
      column: 'physical-inventory.unaccounted',
      placement: 'inline-start',
    },
    {
      anchor: TOUR_ANCHORS.physicalInventoryDelete,
      title: 'onboarding.physical-inventory-draft.delete.title',
      content: 'onboarding.physical-inventory-draft.delete.content',
      placement: 'top',
    },
    {
      anchor: TOUR_ANCHORS.physicalInventoryActions,
      title: 'onboarding.physical-inventory-draft.actions.title',
      content: 'onboarding.physical-inventory-draft.actions.content',
      points: [
        'onboarding.physical-inventory-draft.actions.lots',
        'onboarding.physical-inventory-draft.actions.submit',
        'onboarding.physical-inventory-draft.actions.fix',
      ],
      placement: 'top',
    },
  ],
};
