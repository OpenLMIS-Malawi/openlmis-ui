type TourMove = 'next' | 'prev';

const ARROW_CONTROL =
  'input:not([type="checkbox"], [type="button"], [type="submit"], [type="reset"]), textarea, select, [contenteditable=""], [contenteditable="true"], [role="textbox"], [role="searchbox"], [role="combobox"], [role="spinbutton"], [role="radio"], [role="tab"], [role="slider"], [role="option"], [role="menuitem"]';

/** The step an arrow key asks for, mirrored in RTL; controls that use arrows keep them. */
export function tourMove(event: KeyboardEvent, direction: 'ltr' | 'rtl'): TourMove | null {
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return null;
  if (event.defaultPrevented || event.repeat || event.isComposing) return null;
  if (event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return null;
  if (event.target instanceof Element && event.target.closest(ARROW_CONTROL)) return null;
  const forward = event.key === (direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight');
  return forward ? 'next' : 'prev';
}
