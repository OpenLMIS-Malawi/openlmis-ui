import type { FloatingOptions } from 'react-joyride';

type Middleware = NonNullable<FloatingOptions['middleware']>[number];
type Box = { top: number; bottom: number };

/** Room kept between the tooltip and the screen edge or the part it points at. */
const GAP = 16;
/** Below this the tooltip keeps its height and the page scrolls instead. */
const MIN_HEIGHT = 160;

const sideOf = (placement: string) => placement.split('-')[0];

/** The tallest the tooltip may be on this side of its target, so its buttons stay on screen. */
export function roomFor(side: string, target: Box, viewport: number) {
  const room =
    side === 'bottom' ? viewport - target.bottom : side === 'top' ? target.top : viewport;
  return Math.max(room - GAP * 3, MIN_HEIGHT);
}

/** Where the tooltip's top goes so it clears the spotlit part, or undefined to leave it. */
export function clearOf(side: string, top: number, height: number, spot: Box, viewport: number) {
  if (top >= spot.bottom || top + height <= spot.top) return undefined;
  if (side === 'bottom' && spot.bottom + GAP + height <= viewport - GAP) return spot.bottom + GAP;
  if (side === 'top' && spot.top - GAP - height >= GAP) return spot.top - GAP - height;
  return undefined;
}

/** Caps the tooltip through `--tour-max-height`; the tooltip scrolls its text past that. */
export const fitHeight: Middleware = {
  name: 'tourFitHeight',
  fn({ placement, elements }) {
    const target = (elements.reference as Element).getBoundingClientRect();
    const room = `${roomFor(sideOf(placement), target, window.innerHeight)}px`;
    if (elements.floating.style.getPropertyValue('--tour-max-height') === room) return {};
    elements.floating.style.setProperty('--tour-max-height', room);
    // Measure the capped tooltip now rather than a frame late.
    return { reset: { rects: true } };
  },
};

/** Moves a tooltip that would sit on the spotlit part to just past it, when it fits there. */
export const clearSpotlight = (spotlight: () => Element | null): Middleware => ({
  name: 'tourClearSpotlight',
  fn({ y, placement, rects, elements }) {
    const spot = spotlight()?.getBoundingClientRect();
    if (!spot) return {};
    // Floating UI places in page coordinates; the boxes are in screen coordinates.
    const offset = rects.reference.y - (elements.reference as Element).getBoundingClientRect().top;
    const top = clearOf(
      sideOf(placement),
      y - offset,
      rects.floating.height,
      spot,
      window.innerHeight,
    );
    return top === undefined ? {} : { y: top + offset };
  },
});
