# Testing and browser work

See [Code Conventions](../../AGENTS.md#code-conventions) for unit tests and the local suite budget.

### Browser tests

- Specs use `tests/offline/browser-fixtures.ts`, including persistentContext for selected engine,
  channel and base URL. Temporary profiles belong under os.tmpdir() and are removed afterward.
- Abort failed fixture handlers; keep the guarded preview's independent API denial. Stock POSTs
  must always be stubbed or blocked. Keep URLs relative to baseURL.
- Run pnpm test:offline for Chromium and pnpm test:offline:browsers for installed engines.
  Missing engines and known interception gaps are coverage limits, not passing checks.
  Reproduction recipes belong in the plan. Unit tests cover the no-Web-Locks fallback.
