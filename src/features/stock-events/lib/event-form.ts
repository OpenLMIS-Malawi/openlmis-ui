import { z } from 'zod';
import { parseEditableDate } from '@/components/form/date-value';
import {
  type QuantityValue,
  quantityValue,
  updateQuantityValue,
} from '@/components/form/quantity-value';
import type { ValidAssignment } from '@/components/valid-assignments/types';
import type { Reason } from '@/features/reference-data/lib/types';
import {
  type ConfiguredEventKind,
  EVENT_KINDS,
  type EventKindConfig,
} from '@/features/stock-events/lib/event-kinds';
import {
  contentTotalsTooLarge,
  expandKitLines,
  type KitReasons,
  kitContentsProblem,
} from '@/features/stock-events/lib/kit-unpack';
import type {
  EventLot,
  EventStockCard,
  NewLot,
  StockEvent,
  StockEventLineItem,
} from '@/features/stock-events/lib/types';
import { sameLotCode } from '@/lib/lot-code';
import { randomId } from '@/lib/random-id';
import { MAX_WHOLE_NUMBER, toWholeNumber, wholeNumberText } from '@/lib/whole-number';

const lineFields = z.object({
  key: z.string(),
  stockProblem: z.enum(['missing', 'expired', 'zero-stock', 'excluded']).optional(),
  orderable: z.custom<EventStockCard['orderable']>(),
  lot: z.custom<EventLot | null>(),
  stockOnHand: z.number().nullable(),
  productHasLots: z.boolean(),
  netContent: z.number().nullable().optional(),
  quantityPackSizeChanged: z.boolean().optional(),
  useVVM: z.boolean(),
  counterparty: z.string(),
  counterpartyComments: z.string(),
  reasonId: z.string(),
  reasonFreeText: z.string(),
  quantity: z.object({ doses: z.string(), packs: z.string(), remainder: z.string() }),
  occurredDate: z.string(),
  vvmStatus: z.enum(['', 'STAGE_1', 'STAGE_2'], { error: 'stock-events.vvm-invalid' }),
});

export type EventLine = z.infer<typeof lineFields> & { quantity: QuantityValue };
export type EventFormValues = { lines: EventLine[] };
export type EventSchemaOptions = {
  kind: ConfiguredEventKind;
  reasons: readonly Reason[];
  today: string;
  assignments?: readonly ValidAssignment[];
  defaultReasonId?: string;
};

export type EventLineOptions = Pick<EventSchemaOptions, 'kind'> &
  Partial<Omit<EventSchemaOptions, 'kind' | 'today'>>;
export type NewEventLineOptions = EventLineOptions & { productHasLots: boolean };

export type EventLineCandidate = Omit<EventStockCard, 'id' | 'lot'> & { lot: EventLot | null };

export function newEventLine(
  card: EventLineCandidate,
  previousLine: EventLine | undefined,
  today: string,
  { kind, assignments = [], reasons = [], defaultReasonId, productHasLots }: NewEventLineOptions,
): EventLine {
  const config = EVENT_KINDS[kind];
  const hasCounterparty = config.counterparty !== 'none';
  const assignment = assignments.find((item) => item.id === previousLine?.counterparty);
  const reasonId = config.lockedDefaultReason
    ? (lockedEventReasonId(kind, reasons, defaultReasonId) ?? '')
    : previousLine?.reasonId || listedDefaultReasonId(reasons, defaultReasonId);
  return {
    key: randomId(),
    orderable: card.orderable,
    lot: card.lot,
    stockOnHand: card.stockOnHand,
    productHasLots,
    netContent: card.orderable.netContent,
    useVVM: card.orderable.extraData?.useVVM === 'true',
    counterparty: hasCounterparty ? (previousLine?.counterparty ?? '') : '',
    counterpartyComments: allowsEventCounterpartyComments(config, assignment)
      ? (previousLine?.counterpartyComments ?? '')
      : '',
    reasonId,
    reasonFreeText:
      config.reasonComments && previousLine?.reasonId === reasonId
        ? previousLine.reasonFreeText
        : '',
    quantity: quantityValue('', card.orderable.netContent),
    occurredDate:
      previousLine && parseEditableDate(previousLine.occurredDate)
        ? previousLine.occurredDate
        : today,
    vvmStatus: '',
  };
}

export function allowsEventCounterpartyComments(
  config: EventKindConfig,
  assignment: ValidAssignment | undefined,
): boolean {
  return (
    assignment?.isFreeTextAllowed === true && !!config.counterpartyCommentName?.(assignment.name)
  );
}

export function allowsEventReasonComments(config: EventKindConfig, reason: Reason | undefined) {
  return config.reasonComments && reason?.isFreeTextAllowed === true;
}

export function changeEventReason(line: EventLine, reasonId: string): EventLine {
  return line.reasonId === reasonId ? line : { ...line, reasonId, reasonFreeText: '' };
}

function listedDefaultReasonId(reasons: readonly Reason[], defaultReasonId?: string): string {
  return reasons.find((reason) => reason.id === defaultReasonId)?.id ?? '';
}

export function lockedEventReasonId(
  kind: ConfiguredEventKind,
  reasons: readonly Reason[],
  defaultReasonId?: string,
): string | undefined {
  if (EVENT_KINDS[kind].lockedDefaultReason)
    return listedDefaultReasonId(reasons, defaultReasonId) || reasons[0]?.id;
}

export function eventReasonRequired(
  kind: ConfiguredEventKind,
  reasons: readonly Reason[],
  defaultReasonId?: string,
): boolean {
  return EVENT_KINDS[kind].reasonRequired || !!listedDefaultReasonId(reasons, defaultReasonId);
}

export function eventLinesSchema({
  kind,
  reasons,
  today,
  assignments = [],
  defaultReasonId,
}: EventSchemaOptions) {
  const byId = new Map(reasons.map((reason) => [reason.id, reason]));
  const config = EVENT_KINDS[kind];
  const lockedReasonId = lockedEventReasonId(kind, reasons, defaultReasonId);
  const quantitySchema = wholeNumberText(
    {
      required: 'stock-events.required',
      invalid: 'stock-events.positive-number',
      tooLarge: 'stock-events.number-too-large',
    },
    { min: { value: 1, tooSmall: 'stock-events.positive-number' } },
  );
  const row = lineFields.superRefine((line, context) => {
    const issue = (path: string[], message: string) =>
      context.addIssue({ code: 'custom', path, message });
    const reason = byId.get(line.reasonId);
    if (line.stockProblem) issue(['quantity', 'doses'], 'stock-events.draft-stock-invalid');
    if (config.lockedDefaultReason && !lockedReasonId)
      issue(['reasonId'], 'stock-events.default-reason-unavailable');
    else if (config.lockedDefaultReason && line.reasonId !== lockedReasonId)
      issue(['reasonId'], 'stock-events.default-reason-changed');
    else if (!reason && (eventReasonRequired(kind, reasons, defaultReasonId) || line.reasonId))
      issue(['reasonId'], 'stock-events.required');
    if (config.counterparty !== 'none') {
      const counterparty = assignments.find((item) => item.id === line.counterparty);
      if (!counterparty) issue(['counterparty'], 'stock-events.required');
      if (
        allowsEventCounterpartyComments(config, counterparty) &&
        line.counterpartyComments.length > 255
      )
        issue(['counterpartyComments'], 'stock-events.comments-too-long');
    }

    const quantity = quantitySchema.safeParse(line.quantity.doses);
    if (
      line.quantityPackSizeChanged &&
      quantity.success &&
      toWholeNumber(line.quantity.doses) !==
        toWholeNumber(
          updateQuantityValue(line.quantity, 'packs', line.quantity.packs, line.netContent).doses,
        )
    )
      issue(['quantity', 'doses'], 'stock-events.draft-pack-size-changed');
    if (!quantity.success) {
      for (const error of quantity.error.issues) issue(['quantity', 'doses'], error.message);
    } else if (
      (config.stockOnHandCap === 'always' ||
        (config.stockOnHandCap === 'debit-reason' && reason?.reasonType === 'DEBIT')) &&
      line.stockOnHand !== null &&
      toWholeNumber(line.quantity.doses) > line.stockOnHand
    ) {
      issue(['quantity', 'doses'], 'stock-events.quantity-greater-than-stock-on-hand');
    }

    if (config.contents.type === 'kit') {
      const problem = kitContentsProblem(line.orderable);
      if (problem) {
        issue(
          ['quantity', 'doses'],
          problem === 'not-a-kit'
            ? config.contents.copy.notAKit
            : config.contents.copy.contentsInvalid,
        );
      } else if (quantity.success && expandedQuantityTooLarge(line)) {
        issue(['quantity', 'doses'], config.contents.copy.contentsTooLarge);
      }
    }

    if (!line.occurredDate.trim()) issue(['occurredDate'], 'stock-events.required');
    else if (!parseEditableDate(line.occurredDate)) {
      issue(['occurredDate'], 'stock-events.date-invalid');
    } else if (line.occurredDate > today) {
      issue(['occurredDate'], 'stock-events.date-future');
    }

    if (allowsEventReasonComments(config, reason) && line.reasonFreeText.length > 255) {
      issue(['reasonFreeText'], 'stock-events.comments-too-long');
    }
    if (
      config.reasonComments &&
      line.reasonFreeText.trim() &&
      !allowsEventReasonComments(config, reason)
    ) {
      issue(['reasonFreeText'], 'stock-events.comments-not-allowed');
    }
    if (line.vvmStatus && !line.useVVM) issue(['vvmStatus'], 'stock-events.vvm-not-allowed');
  });
  const lines = z.array(row).superRefine((lines, context) => {
    if (config.contents.type !== 'kit') return;
    const contents = lines.map((line) => ({
      quantity:
        quantitySchema.safeParse(line.quantity.doses).success && !expandedQuantityTooLarge(line)
          ? toWholeNumber(line.quantity.doses)
          : 0,
      children: kitContentsProblem(line.orderable) ? undefined : line.orderable.children,
    }));
    for (const index of contentTotalsTooLarge(contents)) {
      context.addIssue({
        code: 'custom',
        path: [index, 'quantity', 'doses'],
        message: config.contents.copy.contentsTooLarge,
      });
    }
  });
  return z.object({ lines });
}

function expandedQuantityTooLarge(line: EventLine): boolean {
  return !!line.orderable.children?.some(
    (child) => toWholeNumber(line.quantity.doses) * (child.quantity ?? 0) > MAX_WHOLE_NUMBER,
  );
}

export function changeEventCounterparty(line: EventLine, counterparty: string): EventLine {
  return line.counterparty === counterparty
    ? line
    : { ...line, counterparty, counterpartyComments: '' };
}

export function isNewLot(lot: EventLot | null | undefined): lot is NewLot {
  return !!lot && !('id' in lot);
}

export function changeEventLot(
  lines: readonly EventLine[],
  key: string,
  next: Pick<NewLot, 'lotCode' | 'expirationDate'>,
): EventLine[] {
  const old = lines.find((line) => line.key === key)?.lot;
  if (!isNewLot(old)) return [...lines];
  if (old.lotCode !== next.lotCode)
    return lines.map((line) => (line.key === key ? { ...line, lot: { ...old, ...next } } : line));
  return lines.map((line) =>
    isNewLot(line.lot) &&
    sameLotCode(line.lot.lotCode, old.lotCode) &&
    line.lot.expirationDate === old.expirationDate
      ? { ...line, lot: { ...line.lot, expirationDate: next.expirationDate } }
      : line,
  );
}

function lotFields(lot: EventLot | null): Pick<StockEventLineItem, 'lotId' | 'lot'> {
  if (!isNewLot(lot)) return { lotId: lot?.id ?? null };
  return {
    lot: {
      lotCode: lot.lotCode,
      ...(lot.expirationDate && { expirationDate: lot.expirationDate }),
    },
  };
}

function counterpartyFields(
  side: EventKindConfig['counterparty'],
  nodeId: string | undefined,
  comments: string | undefined,
): Partial<StockEventLineItem> {
  if (side === 'destination')
    return { destinationId: nodeId, ...(comments && { destinationFreeText: comments }) };
  if (side === 'source') return { sourceId: nodeId, ...(comments && { sourceFreeText: comments }) };
  return {};
}

export type EventPayloadOptions = {
  kind: ConfiguredEventKind;
  assignments?: readonly ValidAssignment[];
  reasons?: readonly Reason[];
  programId: string;
  facilityId: string;
  signature?: string;
  kitReasons?: KitReasons;
  lines: readonly EventLine[];
};

export function eventPayload({
  kind,
  assignments = [],
  reasons = [],
  programId,
  facilityId,
  signature,
  kitReasons,
  lines,
}: EventPayloadOptions): StockEvent {
  const config = EVENT_KINDS[kind];
  let lineItems: StockEvent['lineItems'] = lines.map((line) => {
    const assignment = assignments.find((item) => item.id === line.counterparty);
    const reason = reasons.find((item) => item.id === line.reasonId);
    return {
      orderableId: line.orderable.id,
      ...lotFields(line.lot),
      quantity: toWholeNumber(line.quantity.doses),
      occurredDate: line.occurredDate,
      ...(line.reasonId && { reasonId: line.reasonId }),
      ...counterpartyFields(
        config.counterparty,
        assignment?.node.id,
        allowsEventCounterpartyComments(config, assignment) && line.counterpartyComments.trim()
          ? line.counterpartyComments
          : undefined,
      ),
      ...(allowsEventReasonComments(config, reason) &&
        line.reasonFreeText.trim() && {
          reasonFreeText: line.reasonFreeText,
        }),
      extraData: line.vvmStatus ? { vvmStatus: line.vvmStatus } : {},
    };
  });
  if (config.contents.type === 'kit') {
    if (!kitReasons) throw new Error('Kit unpack reasons are required');
    lineItems = expandKitLines(
      lineItems,
      lines.map((line) => line.orderable.children),
      kitReasons,
    );
  }
  return {
    programId,
    facilityId,
    ...(config.confirmation.type === 'signature' && signature !== undefined && { signature }),
    ...(config.eventOrigin !== null && { eventOrigin: config.eventOrigin }),
    lineItems,
  };
}

export function refreshStockEventLines(
  lines: EventLine[],
  cards: readonly EventStockCard[],
  today: string,
  kind: ConfiguredEventKind,
): EventLine[] {
  const products = EVENT_KINDS[kind].products;
  const allowed = new Set(
    products.from === 'stock-cards' ? products.cardFilter(cards, today) : cards,
  );
  const key = (id: string, lotId?: string) => JSON.stringify([id, lotId ?? null]);
  const byProductLot = new Map(cards.map((card) => [key(card.orderable.id, card.lot?.id), card]));
  const productsWithLots = new Set(
    [...allowed].filter((card) => card.lot).map((card) => card.orderable.id),
  );
  let changed = false;
  const refreshed = lines.map((line) => {
    const card = isNewLot(line.lot)
      ? undefined
      : byProductLot.get(key(line.orderable.id, line.lot?.id));
    if (products.from === 'approved-products') {
      if (isNewLot(line.lot)) return line;
      const next = { ...line, stockOnHand: card?.stockOnHand ?? null, stockProblem: undefined };
      if (next.stockOnHand === line.stockOnHand && next.stockProblem === line.stockProblem)
        return line;
      changed = true;
      return next;
    }
    const stockProblem = !card
      ? 'missing'
      : allowed.has(card)
        ? undefined
        : card.stockOnHand === 0
          ? 'zero-stock'
          : card.lot?.expirationDate &&
              card.lot.expirationDate < today &&
              products.from === 'stock-cards' &&
              products.cardFilter([{ ...card, lot: { ...card.lot, expirationDate: today } }], today)
                .length
            ? 'expired'
            : 'excluded';
    const next: EventLine = card
      ? {
          ...line,
          stockProblem,
          orderable: card.orderable,
          lot: card.lot,
          stockOnHand: card.stockOnHand,
          netContent: card.orderable.netContent,
          quantityPackSizeChanged:
            line.quantityPackSizeChanged || line.netContent !== card.orderable.netContent,
          useVVM: card.orderable.extraData?.useVVM === 'true',
          productHasLots: productsWithLots.has(card.orderable.id),
        }
      : { ...line, stockProblem, stockOnHand: null };
    if (JSON.stringify(next) === JSON.stringify(line)) return line;
    changed = true;
    return next;
  });
  return changed ? refreshed : lines;
}
