# Malawi OpenLMIS

The new Malawi UI uses the Malawi OpenLMIS name, the Malawi coat of arms on sign-in and in the
sidebar, and a teal theme by default. The browser tab uses the OpenLMIS icon. The interface is
available in English, so there is no language picker. On the screens customized for Malawi,
requisitions are called **LMIS Forms** and lots are called **Batch Numbers**.

CCE Inventory, Equipment Catalog, One Network Integration and Unpack Kit are unavailable in the
new Malawi UI. Bookmarks to those screens show Not Found. The Home equipment summary and the
shipment equipment status are also absent.

**Contact Support** opens the Malawi service desk in a new tab from the sidebar or command
palette. The deployment can supply a different service desk address.

## Deployment values

Set these values on the new UI container and check the generated `/v2/config.json` after
deployment. See the [deployment guide](../deployment/deployment.md) for container configuration.

| Setting | What it controls |
| --- | --- |
| `CONTACT_SUPPORT_URL` | Full HTTPS address for Contact Support. An unset or invalid value uses the [Malawi service desk](https://openlmis.atlassian.net/servicedesk/customer/portal/2). |
| `REPORTING_SERVICES=requisitions,malawi` | Includes Malawi templates in the Reports catalog alongside requisition reports. |
| `SHOW_REQUISITION_LESS_ORDER=false` | Hides Create Orders and closes its creation page. Existing order drafts can still be edited from View Orders. |
| `BATCH_APPROVE_SCREEN` | Set per environment. Use `true` to offer batch approval for multiple LMIS Forms in the same program and `false` for single-form approval. |
| `SUPERSET_URL` | Public Superset address for dashboards, including the Home dashboard. Use an origin that allows the OpenLMIS site to embed the dashboard. |

## Malawi reports and prints

The gateway must route the Malawi report requests to the Malawi reporting service. Check
that the Malawi templates are installed and test the reports with the same rights that users
have. **Orders > View Health Centre Orders** opens its Malawi template directly and is available
to users with View Orders.

| Screen or action | Request path |
| --- | --- |
| View Health Centre Orders | `/api/reports/templates/malawi/f28d0ebd-7276-4453-bc3c-48556a4bd25a`, with the requested format appended when generating |
| LMIS Form PDF | `/api/reports/requisitions/{id}/print` |
| Stock On Hand PDF | `/api/reports/stockCardSummaries/print?program={id}&facility={id}` |
| Physical Inventory PDF | `/api/reports/physicalInventories/{id}?format=pdf` |
| Order PDF or CSV | `/api/reports/templates/malawi/3c9d1e80-1e45-4adb-97d9-208b6fdceeec/{format}?order={id}` |
| Pick And Pack List PDF | `/api/reports/templates/malawi/583ccc35-88b7-48a8-9193-6c4857d3ff60/pdf?shipmentDraftId={id}` |
| Proof Of Delivery PDF | `/api/reports/proofsOfDelivery/{id}/print?format=pdf` |

The Reports generator offers the formats defined by each template. For Distribution List and
LMIS Summary by Facility, select a district before generating a PDF.

## DHIS2 Integration

**Administration > DHIS2 Integration** requires **Manage DHIS2 Integration**
(`DHIS2_MANAGEMENT`) and a running Malawi DHIS2 integration service. The gateway must route
the service's configuration, schedule, execution and queue requests.

- **Logs** shows queued and past runs. Open a response or download a request when available.
- **Schedule Integration** manages automatic runs. To run a schedule manually, select
  **Run Integration**, choose a processing period and check **Logs** for progress.
- **Configuration** manages destination URLs and their authentication. Choose no authentication,
  Basic authentication with a username and password, or Bearer authentication with a token.

## User lockouts

Users with **Manage Users** (`USERS_MANAGE`) can open **Administration > Users > Lockouts**
to find accounts blocked after unsuccessful sign-in attempts. Select one or more accounts,
choose **Unlock Selected Users**, and confirm. Selections carry across pages until the filters
change. The results show which accounts were unlocked, which were missing and which failed.
The gateway must route `POST /api/users/auth/unlock` to the auth service.
