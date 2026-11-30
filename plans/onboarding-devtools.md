# Onboarding Tours: Screen Fit Fixes

No ticket. Follow-up to a Chrome DevTools walk of every tour on a low desktop window (1615x626) and a
phone (390x844). Stacked on FM-212.

## Scope

- **In:** findings 1 to 5 of the walk.
- **Out:** phone scroll jumps between steps (Convert To Order), copy and order nits; a later PR.

## Changes

- **Show Guide step:** the busy Show Guide button no longer hides the Home step that explains it.
- **Tooltip height:** a Floating UI middleware caps the tooltip to the room on its side of the target;
  the text scrolls and the buttons stay on screen. `Card height="fill"` and `CardContent scroll` added.
- **Spotlit lists:** a tooltip that would cover the spotlit part moves just past it when it fits there.
- **Card row actions:** on cards, column steps light the band holding the target (`card-band` anchor on
  `CardBand` and `CardSelectBand`) instead of the whole list.
- **Centred steps:** no scrolling, so Home's first step keeps the header and Refresh in view.

## Checks

- `fit.test.ts` covers the height and clearing rules; onboarding tests pass.
- Browser: Home (no scroll on step 1, Guides step plays), View Orders statuses at 626 px, phone View
  Reports and Users row actions.
