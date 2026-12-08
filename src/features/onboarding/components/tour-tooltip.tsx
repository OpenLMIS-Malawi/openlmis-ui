import { ArrowLeftIcon, ArrowRightIcon, XIcon } from 'lucide-react';
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TooltipRenderProps } from 'react-joyride';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useDirection } from '@/components/ui/direction';
import { Kbd } from '@/components/ui/kbd';
import { cn } from '@/lib/utils';

/** Keeps Joyride's click wiring but not its English labels or the redundant button role. */
function joyrideButton({
  'aria-label': _label,
  title: _title,
  role: _role,
  ...props
}: TooltipRenderProps['primaryProps']) {
  return props;
}

/** The key a button answers to, shown only where a keyboard is likely. */
function KeyHint({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden="true" className="hidden any-pointer-fine:inline-flex">
      <Kbd size="sm">{children}</Kbd>
    </span>
  );
}

export function TourTooltip({
  backProps,
  closeProps,
  index,
  isLastStep,
  primaryProps,
  size,
  skipProps,
  step,
  tooltipProps,
}: TooltipRenderProps) {
  const { t } = useTranslation();
  const rtl = useDirection() === 'rtl';
  const titleId = useId();
  const progressId = useId();
  const contentId = useId();
  const primary = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);

  useEffect(() => {
    if (index >= 0) primary.current?.focus({ preventScroll: true });
  }, [index]);

  // Text cut to fit the screen joins the Tab order, so keyboard users can scroll it.
  useEffect(() => {
    const element = content.current;
    if (!element) return;
    const measure = () => setScrolls(element.scrollHeight > element.clientHeight);
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Tab cycles through the tooltip's stops, so focus never falls behind the overlay.
  const trapTab = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const stops = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('button, [tabindex="0"]'),
    );
    const at = stops.indexOf(document.activeElement as HTMLElement);
    const next = (at + (event.shiftKey ? -1 : 1) + stops.length) % stops.length;
    event.preventDefault();
    stops[next]?.focus();
  };

  return (
    <div
      className={cn('flex max-h-(--tour-max-height) w-80 flex-col', step.data?.wide && 'sm:w-md')}
    >
      <Card
        {...tooltipProps}
        onKeyDown={trapTab}
        aria-labelledby={titleId}
        aria-describedby={`${progressId} ${contentId}`}
      >
        <CardHeader>
          <CardTitle id={titleId}>{step.title}</CardTitle>
          <CardDescription id={progressId}>
            {t('onboarding.progress', { current: index + 1, total: size })}
          </CardDescription>
          <CardAction>
            <Button
              {...joyrideButton(closeProps)}
              aria-label={t('onboarding.close')}
              variant="ghost"
              size="icon-sm"
            >
              <XIcon />
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent
          ref={content}
          id={contentId}
          scroll
          {...(scrolls && { tabIndex: 0, role: 'region', 'aria-labelledby': titleId })}
        >
          {step.content}
        </CardContent>
        <CardFooter>
          <div className="flex w-full flex-wrap items-center gap-2">
            {!isLastStep && (
              <Button {...joyrideButton(skipProps)} aria-keyshortcuts="Escape" variant="ghost">
                {t('onboarding.skip')}
                <KeyHint>Esc</KeyHint>
              </Button>
            )}
            <div className="ms-auto flex gap-2">
              {index > 0 && (
                <Button
                  {...joyrideButton(backProps)}
                  aria-keyshortcuts={rtl ? 'ArrowRight' : 'ArrowLeft'}
                  variant="outline"
                >
                  <KeyHint>
                    <ArrowLeftIcon className="rtl:rotate-180" />
                  </KeyHint>
                  {t('onboarding.back')}
                </Button>
              )}
              <Button
                {...joyrideButton(primaryProps)}
                ref={primary}
                aria-keyshortcuts={isLastStep ? undefined : rtl ? 'ArrowLeft' : 'ArrowRight'}
              >
                {t(isLastStep ? 'onboarding.finish' : 'onboarding.next')}
                {!isLastStep && (
                  <KeyHint>
                    <ArrowRightIcon className="rtl:rotate-180" />
                  </KeyHint>
                )}
              </Button>
            </div>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
