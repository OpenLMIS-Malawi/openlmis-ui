import { memo, useLayoutEffect, useRef, useState } from 'react';
import { formatDateValue } from '@/components/form/date-value';
import { useDateFormat } from '@/components/form/form-messages';
import { cn } from '@/lib/utils';

let selectMeasureContext: CanvasRenderingContext2D | null = null;

function TwoLineSelectLabel({ label }: { label: string }) {
  const element = useRef<HTMLSpanElement>(null);
  const [lines, setLines] = useState([label]);
  useLayoutEffect(() => {
    let active = true;
    const measure = () => {
      if (!active || !element.current) return;
      selectMeasureContext ??= document.createElement('canvas').getContext('2d');
      const context = selectMeasureContext;
      if (!context) return;
      context.font = getComputedStyle(element.current).font;
      const words = label.trim().split(/ +/);
      let best = context.measureText(label).width;
      let next = [label];
      for (let split = 1; split < words.length; split++) {
        const candidate = [words.slice(0, split).join(' '), words.slice(split).join(' ')];
        const width = Math.max(...candidate.map((line) => context.measureText(line).width));
        if (width < best) {
          best = width;
          next = candidate;
        }
      }
      setLines(next);
    };
    measure();
    document.fonts.ready.then(measure);
    document.fonts.addEventListener('loadingdone', measure);
    return () => {
      active = false;
      document.fonts.removeEventListener('loadingdone', measure);
    };
  }, [label]);
  return (
    <span ref={element} className="col-start-1 row-start-1">
      <span className="block whitespace-nowrap">{lines[0]}</span>
      {lines[1] !== undefined && <span className="block whitespace-nowrap">{lines[1]}</span>}
    </span>
  );
}

export function LabelSizer({
  labels,
  wrap = 'nowrap',
  select = false,
}: {
  labels: readonly string[];
  wrap?: 'nowrap' | 'wrap' | 'two-lines';
  select?: boolean;
}) {
  return (
    <div
      aria-hidden
      className={cn(
        'invisible grid h-0 overflow-hidden text-sm',
        wrap === 'wrap' ? 'w-28' : 'w-max',
        select && 'pe-8 ps-2.5',
      )}
    >
      {[...new Set(labels)].map((label) =>
        wrap === 'two-lines' ? (
          <TwoLineSelectLabel key={label} label={label} />
        ) : (
          <span
            key={label}
            className={cn(
              'col-start-1 row-start-1',
              wrap === 'wrap' ? 'whitespace-normal' : 'whitespace-nowrap',
            )}
          >
            {label}
          </span>
        ),
      )}
    </div>
  );
}

function monthLabels(year: string, language: string) {
  return Array.from({ length: 12 }, (_, month) =>
    formatDateValue(`${year}-${String(month + 1).padStart(2, '0')}-28`, language),
  );
}

export const ExpirySizer = memo(function ExpirySizer({
  year,
  language,
}: {
  year: string;
  language: string;
}) {
  return <LabelSizer labels={monthLabels(year, language)} />;
});

export function DateSizer() {
  const dateFormat = useDateFormat();
  return (
    <div
      aria-hidden
      className="invisible flex h-0 w-max items-center overflow-hidden ps-2.5 pe-8 text-sm"
    >
      <span>{dateFormat.replace(/d+|M+/g, '00').replace('yyyy', '0000')}</span>
    </div>
  );
}
