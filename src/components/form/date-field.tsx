import { CalendarIcon, XIcon } from 'lucide-react';
import {
  type ComponentProps,
  type FocusEvent,
  type KeyboardEvent,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  advanceDateText,
  type DateValueMode,
  FIRST_DATE_YEAR,
  formatDateText,
  lastDateYear,
  parseDateText,
  parseDateValue,
  parseEditableDate,
  toDateValue,
  unparsedDateValue,
} from '@/components/form/date-value';
import {
  FieldFrame,
  FieldPopupContext,
  type FieldProps,
  useFieldErrors,
} from '@/components/form/field-frame';
import { useFieldContext } from '@/components/form/form-context';
import { useDateFormat, useDateMessages } from '@/components/form/form-messages';
import { useDirection } from '@/components/ui/direction';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group';
import { Popover, PopoverContent } from '@/components/ui/popover';

type DateFieldProps = FieldProps & {
  dateMode?: DateValueMode;
  calendarDismissKey?: number | undefined;
  size?: 'sm' | 'default' | 'lg';
  clearLabel?: string;
  earliest?: string;
  latest?: string;
};

type CalendarComponent = typeof import('@/components/ui/calendar').Calendar;

type LoadedCalendar = {
  Calendar: CalendarComponent;
  locale: ComponentProps<CalendarComponent>['locale'];
};

const FIRST_MONTH = new Date(FIRST_DATE_YEAR, 0);

export function DateField({
  dateMode,
  calendarDismissKey,
  label,
  size,
  layout,
  hideErrors,
  description,
  required,
  disabled,
  clearLabel,
  earliest,
  latest,
}: DateFieldProps) {
  const field = useFieldContext<string>();
  const state = useFieldErrors(description);

  return (
    <FieldFrame
      description={description}
      disabled={disabled}
      label={label}
      layout={layout}
      hideErrors={hideErrors}
      required={required}
      state={state}
    >
      <DatePicker
        calendarDismissKey={calendarDismissKey}
        dateMode={dateMode}
        size={size ?? (layout === 'inline' ? 'sm' : 'default')}
        clearLabel={clearLabel}
        earliest={earliest}
        latest={latest}
        describedBy={state.describedBy}
        disabled={disabled}
        id={field.name}
        invalid={state.isInvalid}
        onBlur={field.handleBlur}
        onValueChange={field.handleChange}
        required={required}
        resetKey={field.state.meta.isTouched}
        value={field.state.value}
      />
    </FieldFrame>
  );
}

type DatePickerProps = {
  dateMode?: DateValueMode | undefined;
  size?: 'sm' | 'default' | 'lg';
  id: string;
  value: string;
  onValueChange: (value: string) => void;
  onTextChange?: (value: string) => void;
  label?: string | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  clearLabel?: string | undefined;
  earliest?: string | undefined;
  latest?: string | undefined;
  invalid?: boolean | undefined;
  describedBy?: string | undefined;
  onBlur?: (() => void) | undefined;
  onLeave?: () => void;
  onEnter?: () => void;
  resetKey?: boolean | number;
  calendarSide?: 'top' | 'bottom';
  calendarDismissKey?: number | undefined;
};

type DateEdit = {
  text: string;
  value: string;
  calendarValue: string;
  resetKey: DatePickerProps['resetKey'];
};

let tabKey: KeyboardEvent['nativeEvent'] | undefined;

if (typeof document !== 'undefined') {
  document.addEventListener(
    'keydown',
    (event) => {
      tabKey = event.key === 'Tab' ? event : undefined;
      if (tabKey) {
        setTimeout(() => {
          if (tabKey === event) tabKey = undefined;
        }, 0);
      }
    },
    true,
  );
  document.addEventListener(
    'keyup',
    () => {
      tabKey = undefined;
    },
    true,
  );
  document.addEventListener(
    'pointerdown',
    () => {
      tabKey = undefined;
    },
    true,
  );
}

export function DatePicker({
  dateMode,
  size = 'default',
  id,
  value,
  onValueChange,
  onTextChange,
  label,
  required,
  disabled,
  clearLabel,
  earliest,
  latest,
  invalid,
  describedBy,
  onBlur,
  onLeave,
  onEnter,
  resetKey,
  calendarSide = 'bottom',
  calendarDismissKey = 0,
}: DatePickerProps) {
  const labelId = `${id}-label`;
  const requiredId = `${id}-required`;
  const calendarId = `${id}-calendar`;
  const calendarLabelId = `${id}-calendar-label`;
  const { requiredLabel, dateLanguage, loadDateLocale, calendarLabel } = useDateMessages();
  const dateFormat = useDateFormat();
  const direction = useDirection();
  const group = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const afterCalendar = useRef<HTMLSpanElement>(null);
  const insidePointer = useRef(false);
  const withinControl = useRef(false);
  const moveFocusToCalendar = useRef(false);
  const focusInputOnClose = useRef(false);
  const advancedText = useRef<string | undefined>(undefined);
  const compositionBase = useRef<string | undefined>(undefined);
  const lateComposition = useRef<{ base: string; text: string; result: string }>(undefined);
  const [openedFor, setOpenedFor] = useState<number>();
  const open = openedFor === calendarDismissKey;
  const [loaded, setLoaded] = useState<LoadedCalendar | null>(null);
  const [edit, setEdit] = useState<DateEdit>();
  const [editingFormat, setEditingFormat] = useState<string>();
  const [month, setMonth] = useState<Date>();
  const activeEdit = edit?.value === value && edit.resetKey === resetKey ? edit : undefined;
  const calendarValue = activeEdit?.calendarValue ?? value;
  const selected = useMemo(() => parseEditableDate(calendarValue), [calendarValue]);
  const shown = activeEdit?.text ?? formatDateText(value, editingFormat ?? dateFormat, dateMode);
  const clearable = Boolean(clearLabel && !required);
  const showClear = clearable && Boolean(value) && !disabled;
  const first = useMemo(() => (earliest ? parseDateValue(earliest) : undefined), [earliest]);
  const last = useMemo(() => (latest ? parseDateValue(latest) : undefined), [latest]);
  const calendarRequest = useRef(0);
  const calendarOpen = open && loaded !== null && !disabled;
  const reportPopup = useContext(FieldPopupContext);

  useLayoutEffect(() => {
    reportPopup?.(calendarOpen);
    return () => reportPopup?.(false);
  }, [reportPopup, calendarOpen]);

  const loadCalendar = useCallback(() => {
    const request = ++calendarRequest.current;
    return Promise.all([import('@/components/ui/calendar'), loadDateLocale?.()])
      .then(([module, locale]) => {
        if (calendarRequest.current === request) setLoaded({ Calendar: module.Calendar, locale });
      })
      .catch(() => undefined);
  }, [loadDateLocale]);

  useEffect(() => {
    void loadCalendar();
    return () => {
      calendarRequest.current += 1;
    };
  }, [loadCalendar]);

  useEffect(() => {
    if (calendarOpen || !focusInputOnClose.current) return;
    focusInputOnClose.current = false;
    input.current?.focus();
  }, [calendarOpen]);

  if (edit && !activeEdit) {
    setEdit(undefined);
    setMonth(undefined);
  }

  const openCalendar = () => {
    if (!open) {
      moveFocusToCalendar.current = false;
      setMonth(selected ?? first ?? last ?? new Date());
    }
    setOpenedFor(calendarDismissKey);
    if (!loaded) void loadCalendar();
  };

  const focusCalendar = useCallback((node: HTMLDivElement) => {
    const day = node.querySelector<HTMLElement>('[role="grid"] button[tabindex="0"]');
    const target = day ?? node.querySelector<HTMLElement>('select:not(:disabled)');
    if (target) {
      moveFocusToCalendar.current = false;
      target.focus();
    }
  }, []);

  const attachPopup = useCallback(
    (node: HTMLDivElement | null) => {
      popup.current = node;
      if (node && moveFocusToCalendar.current) focusCalendar(node);
    },
    [focusCalendar],
  );

  const closeCalendar = useCallback(() => {
    moveFocusToCalendar.current = false;
    setOpenedFor(undefined);
  }, []);

  const containsFocus = (target: EventTarget | null) =>
    target instanceof Node && (group.current?.contains(target) || popup.current?.contains(target));

  const leaveControl = () => {
    if (!withinControl.current) return;
    withinControl.current = false;
    insidePointer.current = false;
    setEdit(undefined);
    setEditingFormat(undefined);
    closeCalendar();
    onLeave?.();
  };

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (
      containsFocus(event.relatedTarget) ||
      (event.relatedTarget === null && insidePointer.current)
    )
      return;
    const document = event.currentTarget.ownerDocument;
    setTimeout(() => {
      if (group.current && !containsFocus(document.activeElement)) leaveControl();
    }, 0);
  };

  const pick = useCallback(
    (next: string) => {
      focusInputOnClose.current = calendarOpen;
      setEdit(undefined);
      setMonth(undefined);
      closeCalendar();
      onValueChange(next);
      if (!calendarOpen) input.current?.focus();
    },
    [calendarOpen, closeCalendar, onValueChange],
  );
  const calendar = useMemo(() => {
    if (!loaded) return null;
    let weekday: Intl.DateTimeFormat | undefined;
    return (
      <loaded.Calendar
        captionLayout="dropdown"
        month={month ?? selected ?? first ?? last ?? new Date()}
        onMonthChange={setMonth}
        dir={direction}
        disabled={[...(first ? [{ before: first }] : []), ...(last ? [{ after: last }] : [])]}
        endMonth={new Date(lastDateYear(), 11)}
        formatters={{
          formatWeekdayName: (date) => {
            weekday ??= new Intl.DateTimeFormat(dateLanguage, { weekday: 'narrow' });
            return weekday.format(date);
          },
        }}
        locale={loaded.locale}
        mode="single"
        onSelect={(date: Date | undefined) => pick(date ? toDateValue(date) : '')}
        required={!clearable}
        selected={selected}
        startMonth={FIRST_MONTH}
      />
    );
  }, [loaded, dateLanguage, month, selected, first, last, direction, pick, clearable]);

  const changeText = (text: string) => {
    const parsed = parseDateText(text, editingFormat ?? dateFormat, dateMode);
    const next = parsed ?? unparsedDateValue(text, dateMode);
    if (!open) openCalendar();
    setEdit({
      text,
      value: next,
      calendarValue: parsed ?? (text ? calendarValue : ''),
      resetKey: typeof resetKey === 'boolean' ? true : resetKey,
    });
    const date = parsed ? parseEditableDate(parsed) : undefined;
    if (date) {
      setMonth((shown) =>
        shown?.getFullYear() === date.getFullYear() && shown.getMonth() === date.getMonth()
          ? shown
          : date,
      );
    }
    const change = onTextChange ?? onValueChange;
    change(next);
  };

  const advanceText = (previous: string, text: string) => {
    const afterAdded = activeEdit !== undefined && advancedText.current === previous;
    const advanced = advanceDateText(previous, text, editingFormat ?? dateFormat, afterAdded);
    const addedSeparator = advanced.length > text.length && /[/ .-]$/.test(advanced);
    advancedText.current = addedSeparator ? advanced : undefined;
    return advanced;
  };

  const advanceComposed = (base: string, text: string) =>
    text.length === base.length + 1 && text.startsWith(base) ? advanceText(base, text) : text;

  const focusOpenCalendar = () => {
    if (!open) openCalendar();
    if (popup.current && calendarOpen) focusCalendar(popup.current);
    else moveFocusToCalendar.current = true;
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      closeCalendar();
      input.current?.focus();
    }
    if (event.key !== 'Tab') return;
    if (event.target instanceof Node && popup.current?.contains(event.target)) {
      if (event.shiftKey) {
        event.preventDefault();
        input.current?.focus();
      } else {
        afterCalendar.current?.focus();
      }
    } else if (showClear && event.target === input.current && !event.shiftKey) {
      afterCalendar.current?.focus();
    }
    if (open) closeCalendar();
  };

  return (
    <Popover
      onOpenChange={(next, details) => {
        if (next) {
          openCalendar();
        } else if (
          details.reason === 'focus-out' ||
          (details.reason === 'outside-press' && containsFocus(details.event.target))
        ) {
          details.cancel();
        } else if (details.reason === 'outside-press') {
          closeCalendar();
          if (!containsFocus(group.current?.ownerDocument.activeElement ?? null)) leaveControl();
        } else {
          closeCalendar();
          if (details.reason === 'escape-key') input.current?.focus();
        }
      }}
      open={calendarOpen}
    >
      <InputGroup
        onBlur={handleBlur}
        onFocusCapture={() => {
          withinControl.current = true;
        }}
        onPointerDownCapture={() => {
          withinControl.current = true;
          insidePointer.current = true;
        }}
        onPointerUpCapture={() => {
          insidePointer.current = false;
        }}
        onPointerCancelCapture={() => {
          insidePointer.current = false;
        }}
        onKeyDown={handleKeyDown}
        ref={group}
        size={size}
      >
        {label && (
          <InputGroupAddon width="label">
            <span className="truncate" id={labelId} title={label}>
              {label}
            </span>
          </InputGroupAddon>
        )}
        {required && (
          <span className="sr-only" id={requiredId}>
            {requiredLabel}
          </span>
        )}
        <InputGroupAddon align="inline-start">
          <InputGroupButton
            aria-controls={calendarOpen ? calendarId : undefined}
            aria-expanded={calendarOpen}
            aria-haspopup="dialog"
            aria-labelledby={`${calendarLabelId} ${labelId}`}
            disabled={disabled}
            onClick={() => {
              openCalendar();
              input.current?.focus();
            }}
            onMouseDown={(event) => event.preventDefault()}
            size="icon-xs"
            tabIndex={-1}
          >
            <span className="sr-only" id={calendarLabelId}>
              {calendarLabel}
            </span>
            <CalendarIcon />
          </InputGroupButton>
        </InputGroupAddon>
        <InputGroupInput
          aria-controls={calendarOpen ? calendarId : undefined}
          aria-describedby={describedBy}
          aria-haspopup="dialog"
          aria-invalid={invalid}
          aria-labelledby={`${labelId}${required ? ` ${requiredId}` : ''}`}
          aria-required={required || undefined}
          autoComplete="off"
          disabled={disabled}
          id={id}
          onBlur={() => {
            compositionBase.current = undefined;
            lateComposition.current = undefined;
            advancedText.current = undefined;
            setEdit(undefined);
            setEditingFormat(undefined);
            onBlur?.();
          }}
          onChange={(event) => {
            const { value: text, selectionStart } = event.currentTarget;
            const nativeEvent = event.nativeEvent as InputEvent;
            const typedAtEnd =
              nativeEvent.inputType === 'insertText' &&
              !nativeEvent.isComposing &&
              selectionStart === text.length;
            const composing = nativeEvent.isComposing || /Composition/.test(nativeEvent.inputType);
            const late = composing ? lateComposition.current : undefined;
            lateComposition.current = undefined;
            if (late && !nativeEvent.isComposing) {
              if (text === late.text) changeText(late.result);
              else
                changeText(
                  selectionStart === text.length ? advanceComposed(late.base, text) : text,
                );
              return;
            }
            if (!typedAtEnd && !composing) advancedText.current = undefined;
            changeText(typedAtEnd ? advanceText(shown, text) : text);
          }}
          onCompositionEnd={(event) => {
            const base = compositionBase.current;
            compositionBase.current = undefined;
            if (base === undefined) return;
            const { value: text, selectionStart } = event.currentTarget;
            const result = selectionStart === text.length ? advanceComposed(base, text) : text;
            lateComposition.current = { base, text, result };
            if (result !== text) changeText(result);
          }}
          onCompositionStart={(event) => {
            const { value, selectionStart, selectionEnd } = event.currentTarget;
            const atEnd = selectionStart === selectionEnd && selectionEnd === value.length;
            compositionBase.current = atEnd ? shown : undefined;
            lateComposition.current = undefined;
            if (!atEnd) advancedText.current = undefined;
          }}
          onFocus={() => {
            setEditingFormat((format) => format ?? dateFormat);
            if (tabKey) openCalendar();
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              focusOpenCalendar();
            }
            if (event.key === 'Enter' && onEnter) {
              event.preventDefault();
              onEnter();
            }
          }}
          onPointerDown={openCalendar}
          ref={input}
          spellCheck={false}
          type="text"
          value={shown}
        />
        {showClear && (
          <InputGroupAddon align="inline-end">
            <InputGroupButton aria-label={clearLabel} onClick={() => pick('')} size="icon-xs">
              <XIcon />
            </InputGroupButton>
          </InputGroupAddon>
        )}
        <PopoverContent
          align="start"
          anchor={group}
          aria-labelledby={labelId}
          collisionAvoidance={calendarSide === 'top' ? { side: 'none', align: 'shift' } : undefined}
          finalFocus={false}
          id={calendarId}
          initialFocus={false}
          padding="none"
          ref={attachPopup}
          side={calendarSide}
          width="auto"
        >
          {calendar}
        </PopoverContent>
        <span className="sr-only" ref={afterCalendar} tabIndex={-1} />
      </InputGroup>
    </Popover>
  );
}
