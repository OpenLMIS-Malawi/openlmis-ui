import { describe, expect, it } from 'vitest';
import { clearOf, roomFor } from '@/features/onboarding/lib/fit';

describe('roomFor', () => {
  it('fits the tooltip between its target and the screen edge on its side', () => {
    expect(roomFor('bottom', { top: 100, bottom: 140 }, 626)).toBe(438);
    expect(roomFor('top', { top: 500, bottom: 540 }, 626)).toBe(452);
  });

  it('never squeezes the tooltip below a readable height', () => {
    expect(roomFor('bottom', { top: 560, bottom: 600 }, 626)).toBe(160);
  });
});

describe('clearOf', () => {
  const spot = { top: 300, bottom: 500 };

  it('moves a tooltip covering a short spotlit list to just below it', () => {
    expect(clearOf('bottom', 260, 200, spot, 844)).toBe(516);
  });

  it('leaves the tooltip where it is when there is no room past the list', () => {
    expect(clearOf('bottom', 260, 400, spot, 844)).toBeUndefined();
  });

  it('leaves a tooltip that already clears the list', () => {
    expect(clearOf('bottom', 510, 200, spot, 844)).toBeUndefined();
  });

  it('lifts a tooltip above the list on the top side', () => {
    expect(clearOf('top', 350, 200, spot, 844)).toBe(84);
  });

  it('never moves side tooltips', () => {
    expect(clearOf('left', 350, 200, spot, 844)).toBeUndefined();
  });
});
