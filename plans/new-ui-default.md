# New UI as the default

No ticket yet. Rename this file when one exists.

## Summary

Opening an OpenLMIS server shows the new UI. The old UI stays at `/legacy` as a backup. This plan
covers test.openlmis.org only; country servers follow later.

| User opens | They get |
| --- | --- |
| `/` | New UI |
| An old link, such as `/#!/requisitions/view` | The matching new page |
| A link from a system email | The matching new page, with its record or selection |
| An old link with no exact match | The closest screen, or Home |
| `/legacy` or `/legacy/#!/...` | Old UI |
| Back To Legacy | Old UI |

## How it works

1. `/` serves a tiny page that opens `/v2/` and passes on the part of the address after `#`.
   Only the browser can see that part, so the server cannot redirect old links itself.
   If the browser has a saved new UI, password reset links go straight to the reset page, which
   older versions know too.
2. The new UI finds the matching page in `src/lib/legacy-links.ts`.
3. `/legacy` serves the old UI's start page. Its scripts, images and API calls keep their addresses,
   so its code does not change.

## Changes

**New UI (`openlmis-ui`).** Merge this first and wait for its image. The test redeploy then picks up
both changes. On its own, `/` and Back To Legacy work as before.

- Map old links to new pages.
- Add `LEGACY_UI_URL`, the address Back To Legacy opens.
- Send only the site's origin as referrer, so other requests do not carry the reset code
  into server logs.

**Test server (`openlmis-deployment`, `test_env`).** This is the switch.

- Build the old UI's container from the same image plus a small nginx config.
- Keep the old UI's service worker away from `/v2/` and `/api/`.
- Set `LEGACY_UI_URL=/legacy`.

Not included: legacy code, backend services, the gateway, Consul, and moving the new UI from `/v2`
to `/`.

## Email links

| Old link | New page |
| --- | --- |
| `/resetPassword/:token` | Reset Password |
| `/requisition/:id/...` | The requisition, on the same tab |
| `/requisitions/approvalList` | Approve |
| `/requisitions/convertToOrder` | Convert To Order |
| `/requisitions/view` | View Requisitions |
| `/requisitions/initiate?...` | Create/Authorize, with the facility and program chosen |
| `/stockmanagement/stockCardSummaries/:id` | The stock card |
| `/pod/:id` | The proof of delivery |
| `/cce/inventory?...` | CCE Inventory, with the facility and program chosen |

The other old menu screens map to their new screens. Other filters are dropped.

## Why it is built this way

- **`/legacy` has no slash at the end.** Three old API calls use relative addresses and break under
  `/legacy/`, so that address redirects to `/legacy`.
- **Browsers recheck `/` on every visit** and no redirect is permanent, so going back works.
- **The old UI's config is added with a Dockerfile.** The deploy scripts use a remote Docker host and the old
  `docker-compose`, where mounted files and inline configs do not work.

## Known limits

- Someone who used the old UI recently may see it at `/` for the first visit or two.
- A browser with an older new UI saved opens Home from old links until it updates. Password reset
  links still work.
- Offline, `/` works only for people who have used `/legacy`. `/v2/` works for everyone who has
  opened the new UI.
- A reset code can still reach the server log when someone reloads the reset page, or opens the link
  in an older saved new UI.
- Work saved offline in the old UI must be sent from `/legacy`.

## Rollback

Revert the test server change and redeploy. The new UI change can stay. Bookmarks to `/legacy` stop working.

## Checks

Astra 6.3 reviewed this plan before implementation, and its fixes are included.

Passed on a local copy of the full setup on 2026-12-16:

- Links, sign-in, offline use and logout in Chromium, Firefox, WebKit and at phone size.
- All 52 links tried in the old UI stay under `/legacy`.
- A browser that used the old UI before the switch, then after rollback.
- A password reset link in a browser with an older saved new UI.

Passed on test.openlmis.org after its redeploy on 2026-12-17, in Chromium, Firefox and at phone size:
`/`, old links, a reset link, `/legacy`, Back To Legacy and Switch To New UI.

Still to check on test: a real password reset email and real phones.
