import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EVENTS, LIFECYCLE, ORIGIN, PORTAL_ELEMENT_ID, type Step, useJoyride } from 'react-joyride';
import { useDirection } from '@/components/ui/direction';
import { TourLegend } from '@/features/onboarding/components/tour-legend';
import { TourText } from '@/features/onboarding/components/tour-text';
import { TourTooltip } from '@/features/onboarding/components/tour-tooltip';
import { clearSpotlight, fitHeight } from '@/features/onboarding/lib/fit';
import { tourMove } from '@/features/onboarding/lib/keys';
import { toJoyridePlacement } from '@/features/onboarding/lib/placement';
import type { Tour, TourStep } from '@/features/onboarding/lib/types';
import { useResolvedAppearance } from '@/lib/appearance';
import { hasOpenDialog } from '@/lib/has-open-dialog';
import { TOUR_ANCHORS, type TourAnchor } from '@/lib/tour-anchors';

const SPOTLIGHT_PADDING = 8;
/** How long a loaded page may lack every anchor, and how long a loading page may take. */
const PAGE_WAIT_MS = 5000;
const LOAD_WAIT_MS = 30000;

const anchorSelector = (anchor: TourAnchor) => `[data-tour="${anchor}"]`;

/** Shown parts only; Safari before 17.4 lacks checkVisibility, where layout boxes tell instead. */
const isShown = (element: Element | null) =>
  !!element &&
  (typeof element.checkVisibility === 'function'
    ? element.checkVisibility({ visibilityProperty: true })
    : element.getClientRects().length > 0);

/** A skeleton in the page body, outside the top bar whose Show Guide button is busy itself. */
const isPageLoading = () =>
  Array.from(document.querySelectorAll('[data-slot="sidebar-inset"] [aria-busy="true"]')).some(
    (element) => !element.closest('header'),
  );

/** Loading parts; Show Guide is busy only while it prepares the tour that explains it. */
const BUSY = `[aria-busy="true"]:not(${anchorSelector(TOUR_ANCHORS.shellGuide)})`;

/** First shown, loaded match: hidden tab panels and skeletons never play, even after the wait. */
const liveElement = (selector: string) =>
  Array.from(document.querySelectorAll<HTMLElement>(selector)).find(
    (element) => isShown(element) && !element.closest(BUSY),
  ) ?? null;

const shownAnchor = (anchor: TourAnchor) => !!liveElement(anchorSelector(anchor));

/** None while the page is loading, unless `anyway` because the load wait ran out. */
const presentSteps = (tour: Tour, anyway = false) =>
  !anyway && isPageLoading()
    ? []
    : tour.steps.filter(
        (step) => shownAnchor(step.anchor) && (!step.spotlight || shownAnchor(step.spotlight)),
      );

/** Inside a sticky footer such as an editor's Save bar, which stays in view without scrolling. */
const isPinnedBelow = (element: Element | null): boolean => {
  for (let at = element; at; at = at.parentElement) {
    const { position, bottom } = getComputedStyle(at);
    if (position === 'fixed' || (position === 'sticky' && bottom !== 'auto')) return true;
  }
  return false;
};

const nextFrame = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );

/** The section's expand button; absent when the menu shows sections as icon flyouts. */
const sectionTrigger = (anchor: TourAnchor) =>
  document.querySelector<HTMLElement>(
    `${anchorSelector(anchor)} [data-slot="collapsible-trigger"]`,
  );

const isSectionOpen = (anchor: TourAnchor) =>
  sectionTrigger(anchor)?.getAttribute('aria-expanded') === 'true';

function setSectionOpen(anchor: TourAnchor, open: boolean) {
  if (isSectionOpen(anchor) !== open) sectionTrigger(anchor)?.click();
}

const isSelected = (anchor: TourAnchor) =>
  document.querySelector(anchorSelector(anchor))?.getAttribute('aria-selected') === 'true';

/** Clicks the tab and waits until it is selected, at most two seconds. */
async function selectTab(anchor: TourAnchor, follow: (following: boolean) => void) {
  if (isSelected(anchor)) return;
  follow(true);
  document.querySelector<HTMLElement>(anchorSelector(anchor))?.click();
  for (let frame = 0; frame < 120 && !isSelected(anchor); frame++) await nextFrame();
  await nextFrame();
  follow(false);
}

/** The header cell of the column with this label inside the part, when the part is a table. */
const columnHeader = (scope: Element | null, label: string) =>
  Array.from(scope?.querySelectorAll<HTMLElement>('th') ?? []).find(
    (cell) =>
      (cell.textContent?.trim() === label ||
        Array.from(cell.querySelectorAll('[title]')).some(
          (part) => part.getAttribute('title') === label,
        )) &&
      isShown(cell),
  ) ?? null;

const isSidebarShortcut = (event: KeyboardEvent) =>
  (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b';

/** A soft ring that contrasts with the dimmed page in both themes. */
const halo = (token: '--background' | '--foreground') =>
  ({
    pointerEvents: 'none',
    stroke: `color-mix(in oklch, var(${token}) 35%, transparent)`,
    strokeWidth: 6,
    filter: 'blur(3px)',
  }) as const;

/** Resolves a theme token to pixels by applying it to a throwaway element. */
function tokenPixels(property: 'borderTopLeftRadius' | 'height', token: string) {
  const probe = document.createElement('div');
  probe.style[property] = `var(${token})`;
  document.body.append(probe);
  const pixels = Number.parseFloat(getComputedStyle(probe)[property]);
  probe.remove();
  return Number.isFinite(pixels) ? pixels : 0;
}

type TourRunnerProps = {
  tour: Tour;
  onEnd: () => void;
  /** Called when the page shows none of the tour's parts, so there is nothing to play. */
  onUnavailable: () => void;
  onReady: () => void;
  /** Called with true before the tour switches a tab itself, and with false once it has. */
  onFollow: (following: boolean) => void;
};

/** Plays the steps whose part of the page is shown, once the page stops loading. */
export function TourRunner({ tour, onEnd, onUnavailable, onReady, onFollow }: TourRunnerProps) {
  const [steps, setSteps] = useState(() => presentSteps(tour));
  const giveUp = useEffectEvent(onUnavailable);
  const ready = useEffectEvent(onReady);

  useEffect(() => {
    if (steps.length) {
      ready();
      return;
    }
    const started = Date.now();
    let loadedAt: number | undefined;
    const timer = window.setInterval(() => {
      const now = Date.now();
      const loadedOut = now - started >= LOAD_WAIT_MS;
      if (!isPageLoading()) loadedAt ??= now;
      const found = presentSteps(tour, loadedOut);
      if (found.length) setSteps(found);
      else if (!loadedOut && (loadedAt === undefined || now - loadedAt < PAGE_WAIT_MS)) return;
      else giveUp();
      window.clearInterval(timer);
    }, 100);
    return () => window.clearInterval(timer);
  }, [steps.length, tour]);

  return steps.length ? <TourPlayer steps={steps} onEnd={onEnd} onFollow={onFollow} /> : null;
}

function TourPlayer({
  steps,
  onEnd,
  onFollow,
}: {
  steps: readonly TourStep[];
  onEnd: () => void;
  onFollow: (following: boolean) => void;
}) {
  const { t } = useTranslation();
  const direction = useDirection();
  const appearance = useResolvedAppearance();
  const [layout] = useState(() => ({
    spotlightRadius: tokenPixels('borderTopLeftRadius', '--radius-xl'),
    // Scroll targets clear of the sticky app header.
    scrollOffset: tokenPixels('height', '--app-header-height') + SPOTLIGHT_PADDING * 2,
    scrollDuration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300,
  }));
  const [openSections] = useState(
    () =>
      new Set(
        steps
          .filter((step) => step.expand && isSectionOpen(step.anchor))
          .map((step) => step.anchor),
      ),
  );
  // Remember the tab the user was on, to give it back when the tour switches tabs.
  const [userTab] = useState(() => {
    const select = steps.find((step) => step.select)?.select;
    const tab = select && document.querySelector(anchorSelector(select));
    return tab
      ?.closest('[role="tablist"]')
      ?.querySelector('[aria-selected="true"]')
      ?.getAttribute('data-tour') as TourAnchor | undefined;
  });
  const followRef = useRef(onFollow);
  followRef.current = onFollow;
  const [startedAt] = useState(() => window.location.pathname);
  const joyrideSteps = useMemo<Step[]>(
    () =>
      steps.map((step) => {
        // A section's arrow points at its name, not the middle of its open list.
        const target = step.expand
          ? `${anchorSelector(step.anchor)} > button`
          : anchorSelector(step.anchor);
        // In a table, a column step sits beside and highlights that column's header.
        const column = step.column && t(step.column);
        // The spotlit part holding the target, so a page with several lists keeps them together.
        const targetElement = () => liveElement(target);
        const holder = () => {
          const outer = anchorSelector(step.spotlight ?? step.anchor);
          return targetElement()?.closest<HTMLElement>(outer) ?? liveElement(outer);
        };
        // Cards have no header row; there the step lights the target's band instead.
        const band = () =>
          targetElement()?.closest<HTMLElement>(anchorSelector(TOUR_ANCHORS.cardBand)) ?? null;
        const inColumn = column
          ? (fallback: () => HTMLElement | null) => () =>
              columnHeader(holder(), column) ?? fallback()
          : undefined;
        const columnTarget = inColumn?.(targetElement);
        const spotlightTarget = inColumn?.(() => band() ?? holder()) ?? holder;
        // Joyride never scrolls for centred steps but does for sticky parts, which are already shown.
        const still = step.placement === 'center' || isPinnedBelow(targetElement());
        // A wide table scrolls sideways; bring the target into view so the tooltip can reach it.
        const reveal = async () => {
          if (still) return;
          (columnTarget ?? targetElement)()?.scrollIntoView({
            block: 'nearest',
            inline: 'nearest',
          });
          await nextFrame();
        };
        return {
          target: columnTarget ?? targetElement,
          // Joyride would scroll to the spotlight, hiding a target above it under the header.
          ...(step.spotlight && {
            spotlightTarget,
            scrollTarget: columnTarget ?? targetElement,
          }),
          skipScroll: still,
          floatingOptions: {
            middleware: step.spotlight ? [fitHeight, clearSpotlight(spotlightTarget)] : [fitHeight],
          },
          title: t(step.title),
          // Legends need room for a badge column beside its meaning.
          data: { wide: !!step.legend },
          content: (
            <>
              <p>
                <TourText i18nKey={step.content} />
              </p>
              {!!step.points?.length && (
                <ul className="mt-2 flex list-disc flex-col gap-1 ps-4">
                  {step.points.map((point) => (
                    <li key={point}>
                      <TourText i18nKey={point} />
                    </li>
                  ))}
                </ul>
              )}
              {step.legend && <TourLegend items={step.legend} />}
            </>
          ),
          placement: toJoyridePlacement(step.placement ?? 'bottom', direction),
          before: async () => {
            if (step.expand) {
              setSectionOpen(step.anchor, true);
              await nextFrame();
              return;
            }
            if (step.select)
              await selectTab(step.select, (following) => followRef.current(following));
            await reveal();
          },
          ...(step.expand && {
            after: () => {
              if (!openSections.has(step.anchor)) setSectionOpen(step.anchor, false);
            },
          }),
        };
      }),
    [steps, t, direction, openSections],
  );

  // Leaving the page hands the menu to the next page, which opens its own section.
  useEffect(
    () => () => {
      if (window.location.pathname !== startedAt) return;
      for (const step of steps) {
        if (step.expand && !openSections.has(step.anchor)) setSectionOpen(step.anchor, false);
      }
      if (userTab && !isSelected(userTab))
        document.querySelector<HTMLElement>(anchorSelector(userTab))?.click();
    },
    [steps, openSections, userTab, startedAt],
  );
  const { controls, Tour } = useJoyride({
    steps: joyrideSteps,
    run: true,
    continuous: true,
    scrollToFirstStep: true,
    loaderComponent: null,
    tooltipComponent: TourTooltip,
    styles: {
      spotlight: { style: halo(appearance === 'dark' ? '--foreground' : '--background') },
    },
    options: {
      ...layout,
      skipBeacon: true,
      // Joyride's trap hands focus back to Show Guide between steps; the tooltip moves it instead.
      disableFocusTrap: true,
      blockTargetInteraction: true,
      closeButtonAction: 'skip',
      dismissKeyAction: false,
      overlayClickAction: false,
      spotlightPadding: SPOTLIGHT_PADDING,
      arrowColor: 'var(--card)',
    },
    onEvent: ({ type }) => {
      if (type === EVENTS.TOUR_END) onEnd();
    },
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        controls.skip(null);
        return;
      }
      const move = tourMove(event, direction);
      if (!move) return;
      const { index, lifecycle, size } = controls.info();
      // Mid-step hooks would race a move; Finish stays an explicit click.
      if (lifecycle !== LIFECYCLE.TOOLTIP) return;
      if (move === 'next' ? index >= size - 1 : index <= 0) return;
      event.preventDefault();
      controls[move](ORIGIN.KEYBOARD);
    };
    // Collapsing the menu mid-tour would swap an opened section for its icon, out of reach.
    const blockSidebarShortcut = (event: KeyboardEvent) => {
      if (!isSidebarShortcut(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    // A modal hides Joyride's portal from assistive technology and fights its focus trap.
    const observer = new MutationObserver(() => {
      const own = document.querySelector(`#${PORTAL_ELEMENT_ID} [role="alertdialog"]`);
      if (hasOpenDialog({ modalOnly: true, exclude: own })) controls.skip(null);
    });
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('keydown', blockSidebarShortcut, true);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keydown', blockSidebarShortcut, true);
      observer.disconnect();
    };
  }, [controls, direction]);

  return Tour;
}
