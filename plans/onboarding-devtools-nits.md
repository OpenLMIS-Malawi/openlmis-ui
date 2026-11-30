# Onboarding Tours: Scroll Jumps And Order Nits

No ticket. Findings 6 and 7 of the Chrome DevTools walk of every tour. Stacked on #179.

## Changes

- **Convert To Order:** Convert Or Release before Supplying Depot, so the phone tour scrolls one way.
- **Stock On Hand, Create/Authorize:** the results and Periods steps hang from the control above the
  list instead of sitting above it, so the page no longer scrolls back up.
- **Sticky footers:** steps in a bottom-pinned bar (editor Save) no longer scroll the page; Joyride
  only knows `fixed`, not `sticky`.
- **CCE Inventory:** Export CSV before Filters, as the toolbar reads.
- **Stock Card:** the bin card summary comes before Print.
- **Transaction History:** search and Filters copy no longer says After Search, in every locale.

## Notes

- Fulfill Orders keeps its status legend on an empty list: legends are drawn so they read true there.
- Roles' View Rights and Zones' population icons stay out of the shared Administration legend, which
  20 lists share; the step says to point at an icon for its name.
- CCE Inventory showed no phone scroll jump on the test server data.

## Checks

- Phone walks (390x844): Convert, Stock On Hand, Create/Authorize, CCE Inventory and template editor
  scroll one way; onboarding tests pass.
