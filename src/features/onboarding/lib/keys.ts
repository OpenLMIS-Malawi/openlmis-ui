export type TourMove = 'next' | 'prev';

const TEXT_FIELD =
  'input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="reset"]), textarea, select, [contenteditable=""], [contenteditable="true"], [role="textbox"], [role="searchbox"], [role="combobox"], [role="spinbutton"]';

/** The step an arrow key asks for, mirrored in RTL; text fields keep their arrows. */
export function tourMove(event: KeyboardEvent, direction: 'ltr' | 'rtl'): TourMove | null {
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return null;
  if (event.defaultPrevented || event.repeat || event.isComposing) return null;
  if (event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return null;
  if (event.target instanceof Element && event.target.closest(TEXT_FIELD)) return null;
  const forward = event.key === (direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight');
  return forward ? 'next' : 'prev';
}
