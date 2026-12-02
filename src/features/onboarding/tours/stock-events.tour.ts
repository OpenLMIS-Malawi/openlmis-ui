import type { ParseKeys } from 'i18next';
import type { Tour } from '@/features/onboarding/lib/types';
import { viewMenuStep } from '@/features/onboarding/tours/list-steps';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

const KINDS = ['issue', 'receive', 'adjustments', 'unpack'] as const;
type Kind = (typeof KINDS)[number];

const SCAN = 'onboarding.stock-event.picker.scan';
const NOT_DOWNLOADED = 'onboarding.stock-event.programs.offline';
const SUBMIT_OFFLINE = 'onboarding.stock-event.submit.offline';
const COPIES_LINE = 'onboarding.stock-event.lines.copy';
const DEFAULT_REASON = 'onboarding.stock-event.lines.reason-default';

/** Details per kind; Unpack has no scanning, offline download or offline submit. */
const POINTS = {
  issue: {
    programs: [NOT_DOWNLOADED],
    picker: [SCAN],
    lines: [
      'onboarding.stock-issue.lines.fields',
      DEFAULT_REASON,
      'onboarding.stock-issue.lines.optional',
      COPIES_LINE,
    ],
    submit: ['onboarding.stock-issue.submit.print', SUBMIT_OFFLINE],
  },
  receive: {
    programs: [NOT_DOWNLOADED],
    picker: ['onboarding.stock-receive.picker.new-lot', SCAN],
    lines: [
      'onboarding.stock-receive.lines.fields',
      DEFAULT_REASON,
      'onboarding.stock-receive.lines.optional',
      COPIES_LINE,
      'onboarding.stock-receive.lines.new-lot',
    ],
    submit: ['onboarding.stock-receive.submit.print', SUBMIT_OFFLINE],
  },
  adjustments: {
    programs: [NOT_DOWNLOADED],
    picker: [SCAN],
    lines: [
      'onboarding.stock-adjustments.lines.reason',
      'onboarding.stock-adjustments.lines.fields',
      'onboarding.stock-adjustments.lines.optional',
      COPIES_LINE,
    ],
    submit: [SUBMIT_OFFLINE],
  },
  unpack: {
    programs: [],
    picker: [],
    lines: ['onboarding.stock-unpack.lines.leave'],
    submit: [],
  },
} satisfies Record<Kind, Record<'programs' | 'picker' | 'lines' | 'submit', ParseKeys[]>>;

export const stockEventTours: readonly Tour[] = KINDS.flatMap((kind): Tour[] => [
  {
    id: `stock-${kind}-programs`,
    routeIds: [`/(protected)/_protected/stock-management/${kind}`],
    steps: [
      {
        anchor: TOUR_ANCHORS.stockEventPrograms,
        title: 'onboarding.stock-event.programs.title',
        content: `onboarding.stock-${kind}.programs.content`,
        points: POINTS[kind].programs,
      },
    ],
  },
  {
    id: `stock-${kind}-editor`,
    routeIds: [`/(protected)/_protected/stock-management/${kind}_/$programId`],
    steps: [
      {
        anchor: TOUR_ANCHORS.stockEventPicker,
        title: `onboarding.stock-${kind}.picker.title`,
        content: `onboarding.stock-${kind}.picker.content`,
        points: POINTS[kind].picker,
      },
      {
        anchor: TOUR_ANCHORS.listSearch,
        title: 'onboarding.stock-event.search.title',
        content: 'onboarding.stock-event.search.content',
      },
      {
        anchor: TOUR_ANCHORS.stockEventSaved,
        title: 'onboarding.stock-event.saved.title',
        content: 'onboarding.stock-event.saved.content',
        points: [
          'onboarding.draft-status.saved',
          'onboarding.draft-status.saving',
          'onboarding.draft-status.failed',
          'onboarding.stock-event.saved.archived',
        ],
      },
      {
        anchor: TOUR_ANCHORS.stockEventUnit,
        title: 'onboarding.stock-event.unit.title',
        content: 'onboarding.stock-event.unit.content',
      },
      viewMenuStep,
      {
        // The lines fill the screen, so the tooltip hangs from the toolbar just above them.
        anchor: TOUR_ANCHORS.listView,
        spotlight: TOUR_ANCHORS.stockEventLines,
        title: 'onboarding.stock-event.lines.title',
        content: `onboarding.stock-${kind}.lines.content`,
        points: POINTS[kind].lines,
      },
      {
        anchor: TOUR_ANCHORS.stockEventClear,
        title: 'onboarding.stock-event.clear.title',
        content: 'onboarding.stock-event.clear.content',
        placement: 'top',
      },
      {
        anchor: TOUR_ANCHORS.stockEventSubmit,
        title: 'onboarding.stock-event.submit.title',
        content: `onboarding.stock-${kind}.submit.content`,
        points: POINTS[kind].submit,
        placement: 'top',
      },
    ],
  },
]);
