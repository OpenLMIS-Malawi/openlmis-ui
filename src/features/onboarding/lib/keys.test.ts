import { describe, expect, it } from 'vitest';
import { tourMove } from '@/features/onboarding/lib/keys';

/** Dispatches the key on a fresh element, so the event carries a real target. */
function press(
  key: string,
  init: KeyboardEventInit = {},
  target: HTMLElement = document.createElement('button'),
) {
  document.body.append(target);
  let event: KeyboardEvent | undefined;
  target.addEventListener('keydown', (pressed) => {
    event = pressed;
  });
  target.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }),
  );
  target.remove();
  if (!event) throw new Error('no keydown');
  return event;
}

function element(html: string) {
  const holder = document.createElement('div');
  holder.innerHTML = html;
  return holder.firstElementChild as HTMLElement;
}

describe('tourMove', () => {
  it.each([
    ['ArrowRight', 'ltr', 'next'],
    ['ArrowLeft', 'ltr', 'prev'],
    ['ArrowRight', 'rtl', 'prev'],
    ['ArrowLeft', 'rtl', 'next'],
    ['ArrowDown', 'ltr', null],
    ['Enter', 'ltr', null],
  ] as const)('reads %s in %s as %s', (key, direction, move) => {
    expect(tourMove(press(key), direction)).toBe(move);
  });

  it.each([
    ['Ctrl', { ctrlKey: true }],
    ['Alt', { altKey: true }],
    ['Shift', { shiftKey: true }],
    ['Meta', { metaKey: true }],
    ['a held key', { repeat: true }],
    ['IME composition', { isComposing: true }],
  ])('ignores arrows with %s', (_name, init) => {
    expect(tourMove(press('ArrowRight', init), 'ltr')).toBeNull();
  });

  it('ignores an arrow another handler already took', () => {
    const target = document.createElement('button');
    target.addEventListener('keydown', (event) => event.preventDefault());
    expect(tourMove(press('ArrowRight', {}, target), 'ltr')).toBeNull();
  });

  it.each([
    '<input />',
    '<textarea></textarea>',
    '<select></select>',
    '<div contenteditable="true"></div>',
    '<div role="textbox" tabindex="0"></div>',
    '<div role="searchbox" tabindex="0"></div>',
    '<div role="combobox" tabindex="0"></div>',
    '<div role="spinbutton" tabindex="0"></div>',
    '<input type="radio" />',
    '<div role="radio" tabindex="0"></div>',
    '<div role="tab" tabindex="0"></div>',
    '<div role="slider" tabindex="0"></div>',
    '<div role="option" tabindex="0"></div>',
    '<div role="menuitem" tabindex="0"></div>',
  ])('leaves arrows to the control %s', (html) => {
    expect(tourMove(press('ArrowRight', {}, element(html)), 'ltr')).toBeNull();
  });

  it('moves from a checkbox, which does not use the arrows', () => {
    expect(tourMove(press('ArrowRight', {}, element('<input type="checkbox" />')), 'ltr')).toBe(
      'next',
    );
  });
});
