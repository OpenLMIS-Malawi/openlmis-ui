import type { ColumnVisibilityState } from '@tanstack/react-table';
import { EventLineTable } from '@/features/stock-events/components/event-line-table-view';
import { useEventForm } from '@/features/stock-events/hooks/use-event-form';
import type { ConfiguredEventKind } from '@/features/stock-events/lib/event-kinds';
import type { QuantityUnit } from '@/lib/quantity';

export function EventLineTableSkeleton({
  kind,
  unit,
  columnVisibility,
  busy = true,
  cards = false,
}: {
  kind: ConfiguredEventKind;
  unit: QuantityUnit;
  columnVisibility: ColumnVisibilityState;
  busy?: boolean;
  cards?: boolean;
}) {
  const today = '';
  const form = useEventForm({ kind, reasons: [], today, onValid: () => {}, onInvalid: () => {} });
  return (
    <div aria-busy={busy || undefined}>
      <EventLineTable
        cards={cards}
        kind={kind}
        unit={unit}
        columnVisibility={columnVisibility}
        form={form}
        lines={[]}
        reasons={[]}
        reasonRequired={false}
        today={today}
        disabled
        search={{}}
        onSearchChange={() => {}}
        onRemove={() => {}}
        onClearFilter={() => {}}
      />
    </div>
  );
}
