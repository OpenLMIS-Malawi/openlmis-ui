# New UI as the default

No ticket yet. Rename this file when one exists.

## Summary

People who open the normal address of an OpenLMIS server get the new UI. The old UI stays
available as a backup at `/legacy`. Old links, including those in system emails, open the
matching page in the new UI. This plan covers test.openlmis.org only; country servers follow later.

| User opens | They get |
| --- | --- |
| `/` | New UI at `/v2` |
| `/#!/requisitions/view` | `/v2/requisitions/view` |
| `/#!/resetPassword/<code>` | `/v2/reset-password/<code>` |
| An old link with no match | New UI home page |
| `/legacy` or `/legacy/#!/...` | Old UI |
| Back To Legacy | Old UI at `/legacy` |

## Scope

- **In:** old link handling and a Back To Legacy address setting in `openlmis-ui`; the switch on
  `deployment/test_env` in `openlmis-deployment`.
- **Out:** country servers, moving the new UI from `/v2` to `/`, legacy module or backend
  changes, and the gateway, Consul and `openlmis-config`.

## Decisions

- **Only legacy's start page moves.** `/legacy` serves its `index.html`; its scripts, images and
  API calls keep their root addresses, so no legacy image is rebuilt from source.
- **No trailing slash.** Legacy has three relative `api/users/...` calls that break under
  `/legacy/`, so `/legacy/` redirects to `/legacy`. Browsers keep the `#!/...` part.
- **The link map lives in the new UI.** The server never sees the part after `#`. The page at `/`
  only passes it on to `/v2/`, and the app's index route resolves it. Route types check every
  target, and forks get the map through the usual sync.
- **Closest page wins.** A deeper old link with no exact match opens its parent screen, for example
  an old user edit link opens Users. Anything unknown opens Home.
- **Filters are dropped,** except facility, program, supervised and emergency, which email
  links need. Requisition tabs and the requisitions picked for batch approval also carry over.
- **Reset codes stay out of server logs.** The new UI's document sends only its origin as referrer,
  since the gateway logs referrers and the reset page has the code in its path.
- **Temporary by design.** The page at `/` is `no-cache` and no redirect is permanent, so rollback works.
- **The old UI's worker ignores `/v2/` and `/api/`.** nginx puts a short script before the image's
  own `sw.js`, so nothing is regenerated when the old UI version changes.

## PR 1: `openlmis-ui`

Safe to merge and deploy first: with the setting empty and no `#!/` links, nothing changes.

| File | Change |
| --- | --- |
| `src/lib/legacy-links.ts` | `legacyLinkTarget(hash)` returns typed link options or `undefined` |
| `src/routes/index.tsx` | `beforeLoad` redirects (replace) to the target, or to `/home` |
| `src/lib/runtime-config.ts` | Read `legacyUiUrl` from `config.json` |
| `src/lib/legacy-home.ts` | Use `legacyUiUrl`, then `VITE_LEGACY_UI_URL`, exactly as written; otherwise the parent of the base path, as today |
| `index.html` | `strict-origin` referrer policy |
| `docker/config.json.template`, `docker/entrypoint.sh`, `docker-compose.yml` | `LEGACY_UI_URL` |
| `docs/deployment/deployment.md`, `docs/dual-boot/dual-boot.md`, `README.md` | Describe the setting, old links and the default switch |

### Link map

Email links, with the service that sends them:

| Old link | New page | Sent by |
| --- | --- | --- |
| `/resetPassword/:token` | `/reset-password/$token` | auth |
| `/requisition/:id/...` | `/requisitions/view/$requisitionId` | requisition |
| `/requisitions/convertToOrder` | `/requisitions/convert` | requisition, notification |
| `/requisitions/approvalList` | `/requisitions/approve` | notification |
| `/requisitions/view` | `/requisitions/view` | notification |
| `/requisitions/initiate?facility&program&emergency&supervised` | `/requisitions/initiate` with the same selection | stockmanagement |
| `/stockmanagement/stockCardSummaries/:id` | `/stock-management/stock-on-hand/$stockCardId` | stockmanagement |
| `/pod/:id` | `/orders/proof-of-delivery/$podId` | fulfillment |
| `/cce/inventory?facility&program&supervised` | `/cce/inventory` with the same selection | cce |

Every other screen in the old menu maps to its new screen. Shipment, transaction and report links
keep their record.

## PR 2: `openlmis-deployment`, `deployment/test_env`

This is the switch. Merge it after PR 1 is deployed on test.

- `docker-compose.yml`: build `reference-ui` from `./legacy-ui`, passing
  `OL_REFERENCE_UI_VERSION`; set `LEGACY_UI_URL: /legacy` on `openlmis-ui`.
- `legacy-ui/Dockerfile`: the same `openlmis/reference-ui` image plus the three files below. A
  Dockerfile because the scripts deploy to a remote Docker host with the old `docker-compose`
  command, where bind mounts and inline configs do not work. `service-configuration` already does this.
- `deploy_to_test_env.sh`: `build --pull reference-ui`, so every deploy gets the current old UI
  image. `pull_images.sh` skips services that are built.
- `legacy-ui/default.conf`: `/`, `/legacy`, `/legacy/`, `/index.html`, `/sw.js`, then legacy's files
  with today's gzip settings. `/` uses `try_files`; `alias` returns 500 there.
- `legacy-ui/start.html`: sends the browser to `/v2/`, keeping the `#` part.
- `legacy-ui/sw-prefix.js`: keeps the old UI's worker away from `/v2/` and `/api/`, opens
  `/v2/` when `/` is offline, and refreshes the browser's saved copy of `/`.

## Known limits

- Someone who used the old UI recently may see it at `/` for the first visit or two.
- Someone with an older new UI saved in the browser opens Home from an old link, password reset
  included, until they update it. So PR 1 goes out some days before PR 2.
- Offline, `/` opens the new UI only for people who have used `/legacy`. `/v2/` is the address to
  bookmark, and `/legacy` opens offline from the second visit.
- Drafts and queued events made offline in the old UI stay in the old UI. Send them from `/legacy`.
- Old bookmarks with other filters open the page without them.
- Going to `/legacy` can still ask for a separate sign-in, as today.
- Automated tests that open the old UI at `/` need `/legacy`.

## Rollback

Revert PR 2 and redeploy. `/` serves the old UI again and Back To Legacy returns to `/`. PR 1 can stay.
Bookmarks to `/legacy` stop working after a full revert; keep only the `/legacy` location if that matters.

## Checks

- Unit: link map cases (email links, parent fallback, unknown, selection), Back To Legacy address.
- Local stack with the real gateway, Consul, the built old UI image and the built new UI image,
  against test.openlmis.org data:
  - every row of the summary table, signed in and signed out
  - fresh legacy sign-in, reload, offline reopen and logout at `/legacy`
  - a browser that used the old UI at `/` before the switch, then after rollback
  - the old UI's new worker adds nothing from `/v2/` or `/api/`; older saved entries may remain
  - Chromium, Firefox, WebKit and a phone size
- After deploying test: a real password reset email, and Back To Legacy.

## Validation

Astra 6.3 reviewed the plan before implementation: sound with fixes, all included above.

Checked on 2026-12-16 on a local stack with the real gateway, Consul and both built images:

- Every summary row, sign-in, reload, offline and logout pass in Chromium, Firefox, WebKit and at
  phone size.
- 52 links in the old UI's menu stay under `/legacy`.
- A browser that used the old UI before the switch saw it once more at `/`, then the new UI. After
  rollback it opened the old UI straight away.

Still to check on test: a real password reset email, real phones and the deploy job itself.
