# Browser write guard

Use this for planning and reviews of both OpenLMIS UIs. Every browser runs headless;
never open a visible window. Use an authorized headless preview or a disposable
headless browser. One agent drives a shared browser at a time. Install
the guard on the context before opening the app or legacy pages, including popups.

Record the app, legacy and separate API origins for the review. Apply the guard
to every origin in the browser context, including prefixes and unlisted origins.
Permit GETs, including Vite source URLs such as
`/src/features/users/api/api.ts`. Intercept every other method. Match fixtures by
origin, method and path. Stub writes with synthetic responses or abort them before
network transport. Abort on a failed or missing write fixture.
A permission to sign in applies to the intended `POST /api/oauth/token` only. If that
request is allowed to reach the named origin, refuse redirects. An expired session
calls for the authorized sign-in flow. Observe legacy screens with reads and isolated
fixtures.

For a Playwright context, the sign-in exception below uses the standard root API
prefix. Use one dispatch guard for all writes so another matching route cannot
bypass the check. Create the context with
`serviceWorkers: 'block'` when the service worker is outside the scenario.

```js
async function guardApi(context, fixtureFor, signInOrigin) {
  const fixtureErrors = [];
  await context.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    if (method === 'GET') return route.continue();
    try {
      const fixture = await fixtureFor({ url, method, request });
      if (fixture) return await route.fulfill(fixture);
      if (method === 'POST' && url.origin === signInOrigin && url.pathname === '/api/oauth/token') {
        const response = await route.fetch({ maxRedirects: 0 });
        if (response.status() < 300 || response.status() >= 400) {
          return await route.fulfill({ response });
        }
      }
    } catch (error) {
      fixtureErrors.push(error);
      await route.abort('blockedbyclient').catch(() => {});
      return;
    }
    await route.abort('blockedbyclient');
  });
  return fixtureErrors;
}
```

For offline, service-worker or retry checks, use the
[project offline browser fixtures](../../../../docs/rules/testing-and-browser.md#browser-tests)
and the guarded local production preview. Its server rejects unstubbed API requests
independently of interception. Keep real credentials and real writes out of offline
fixtures. Confirm on both app and legacy origins that reads work and fixture writes
receive only their fixture responses. Verify unmatched writes to a gateway prefix
and to an unlisted origin are blocked. Confirm failed fixtures reach no server. If
the available preview cannot guard the relevant requests, use a local fixture or
report the blocked browser coverage.

Check the returned fixture errors after the scenario and report unexpected errors as
a failed check. Close the disposable context and browser in `finally`. For a retained shared
context, remove only handlers installed for the check after the pages are safe.
Save approved desktop and phone screenshots under `.screenshots/<KEY>/` (or
`.screenshots/pr-<n>/`) with their tested SHA. Use the runtime's dialog handler for
native leave prompts and prefer in-app navigation. Wait for charts and other async
UI to settle before inspection. Retry a read if the server is temporarily down and
record unavailable checks. Stop only processes started for the check.
