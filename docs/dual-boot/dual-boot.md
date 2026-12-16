# Dual-boot

OpenLMIS is being rebuilt, but not all at once. Two UIs run side by side on the same
server and you choose which to use, screen by screen. The new one does not replace
the old one, so anything not rebuilt yet still works, and you can always go back.

This page describes what that looks like in practice. For how it is wired up, see
[deployment.md](../deployment/deployment.md).

## Where each UI lives

Both are served from the same address. Only the path differs.

| | Address |
| --- | --- |
| Existing UI | `https://<server>/` |
| New UI | `https://<server>/v2/` |

So a facility on the old UI is at `/#!/administration/facilities`, and the new
home page is at `/v2/home`. Nothing about the old UI changes, and no existing
link or bookmark breaks.

Some servers open the new UI by default. There, `https://<server>/` and old links open the new
UI, and the old one is at `https://<server>/legacy`. Back To Legacy opens it.

The `/v2` prefix is configurable. It is chosen when the container image is built.

## Choosing which one to use

Per screen, not per session. Both are running, so a user can work in the old UI all
morning, open one screen in the new one, and go back. There is no switch to flip and
no migration a user has to opt into.

Today the new UI has these screens:

| Screen | What you can do |
| --- | --- |
| Login | Sign in, and ask for an email to reset a forgotten password |
| Home | See what needs your attention, based on your rights: requisitions to approve or convert, open orders, requisitions by month and by status, and cold chain equipment. If a dashboard report is set to show on Home and you have access to it, it appears below these cards |
| Administration / Users | Find, add and edit users, reset their passwords, and give them roles, including copying another user's roles. Needs the Manage Users right; without it the menu leaves Users out and the page says so |
| Administration / Roles | Find roles, see their rights, and create or edit them. Opening the page needs Manage Users, seeing a role's rights needs View Rights, and creating or editing needs Manage User Roles and View Rights |
| Administration / Service Accounts | See the API keys other systems use, copy them, add a new one and delete one. Needs the Manage Service Accounts right; without it the menu leaves Service Accounts out and the page says so |
| Administration / Reports | Find, add, edit and delete dashboard reports, and choose which one appears on Home. Needs the Manage Reports right |
| Administration / Manage BUQ | See, add, edit and delete remarks and sources of funds used in forecasts. Needs the Manage BUQ right |
| Administration / Report Categories | See, add, rename and delete categories that group reports. Needs the Manage Report Categories right |
| Administration / System Notifications | Find, add and edit messages shown to users, and set when they appear and expire. Needs the Manage System Notifications right |
| Administration / Facilities | Find facilities by name or zone, add one with its programs, and edit one. Needs the Manage Facilities right |
| Administration / Facility Types | See facility types, and add or edit one. Needs the Manage Facilities right |
| Administration / Lots | Find lots by product and expiry dates, and correct a lot's code or dates. Needs the Manage Lots right |
| Administration / Programs | Find programs, and add or edit one. Needs the Manage Programs right |
| Administration / Processing Schedules | See processing schedules, add one, and view or add its reporting periods in the Edit dialog. Needs the Manage Processing Schedules right |
| Administration / One Network Integration | Check whether the integration is enabled and turn it on or off. Needs the Manage System Settings right |
| Administration / Products | Find products by code, name or program, add one, and edit its details, programs, facility types and kit contents. Needs the Manage Orderables right or the Manage Facility Approved Orderables right; adding needs Manage Orderables |
| Administration / Reasons | See the reasons stock moves for, add one, and edit one with its tags and the programs and facility types it is offered in. Needs the Manage Stock Card Line Item Reasons right |
| Administration / Requisition Groups | Find requisition groups by name, zone or program, view their programs, schedules and member facilities, and add or edit a group. Needs the Manage Requisition Groups right |
| Administration / Supervisory Nodes | Find supervisory nodes by name or zone, and edit one with its parent, child nodes and partner nodes. Needs the Manage Supervisory Nodes right |
| Administration / Valid Destinations | See where each type of facility may issue stock to, per program, filter by facility and program, add one and delete one or several at once. Needs the Manage Stock Destinations right |
| Administration / Valid Sources | The same for where each type of facility may receive stock from. Needs the Manage Stock Sources right |
| Stock Management / Stock On Hand | Pick your facility, or one you supervise, and a program, then see its stock by product and lot. Filter by product code, product name or lot code, show packs or doses, and print the report. Needs the View Stock Cards right for that facility and program |
| Stock Management / Stock Card | Open View on a Stock On Hand row to see the bin card, with its transactions and running balances, newest first. Page through the history, show packs or doses, print the bin card, open the transaction behind a document number, and return with your filters kept. Needs the View Stock Cards right for the card’s facility and program |
| Stock Management / Transaction History | Pick your facility, or one you supervise, and a program, then see the issues, receipts and adjustments recorded there, newest first. Filter by type, dates and document number, and open one to see every line, with packs or doses, and print it. Reverse some or all lines of an issue, receipt or adjustment from its transaction page with the Cancel Stock Events right. Needs the View Stock Cards right for that facility and program |
| Stock Management / Adjustments | Pick a program at your home facility, add products and lots, enter reasons, quantities and dates, then confirm and optionally sign. Needs the Adjust Stock right for that facility and program; adding products also needs View Stock Cards |
| Stock Management / Issue | Pick a program at your home facility, add products and lots, choose a destination for each line, enter quantities and dates, then sign and submit. You can print the issue report afterwards. Needs the Adjust Stock and View Stock Cards rights for that facility and program |
| Stock Management / Receive | Pick a program at your home facility, add the products and lots you received, choose where each line came from, enter quantities and dates, then sign and submit. Every product approved for your facility is offered, even with no stock yet. With the Manage Lots right you can add a new lot with its code and expiry date, and correct it before submitting. You can print the receive report afterwards. Needs the Adjust Stock and View Stock Cards rights for that facility and program |
| Stock Management / Unpack | Pick a program at your home facility, add kits and lots, enter quantities and dates, then confirm. Unpacking reduces kit stock and adds the contents to stock. Needs the Adjust Stock and View Stock Cards rights for that facility and program |
| Stock Management / Physical Inventory | Start or continue a draft at your home facility, count products and lots, record reasons for differences, save to the server, delete the draft or sign and submit it, then print the report. Changes are also saved on this device. Needs the Edit Physical Inventories and View Stock Cards rights for that facility and program; adding new lots needs Manage Lots |
| Requisitions / View Requisitions | Pick a facility you may view, find its requisitions, filter by program, status and date initiated, and open one. Needs View Requisitions through a facility grant or supervision role |
| Requisitions / Convert To Order | Select approved requisitions, choose supplying facilities and convert them to orders, or release them without orders. Needs the Edit Orders right |
| Requisitions / Approve | Find requisitions awaiting your approval, open one or approve selected requisitions. Needs the Approve Requisitions right for the program and supervisory node |
| Requisitions / Create Orders | Choose requesting facilities and a program, add products and quantities, save drafts and create orders. Needs the Create Orders right |
| Requisitions / Requisition | Read its products, patients when offered, comments, history and costs, show packs or doses, and print it. Creators and authorizers can edit products, patients and comments, save changes on this device, sync with the server, submit or authorize, skip and delete when permitted. Approvers can approve or reject in the new UI. The server checks access to each record |
| Orders / View Orders | Choose a supplying facility, filter and sort its orders, print or download them, edit drafts and retry failed transfers when permitted. Needs View Orders or Manage Proof Of Delivery |
| Orders / Fulfill Orders | Find orders waiting for fulfillment and open one with Start Fulfillment or Continue Fulfillment. Needs View Shipments or Edit Shipments |
| Orders / Shipment | See the order's products with the stock on hand of each lot, show packs or doses, and print the shipment. With Edit Shipments for the supplying facility, enter fill quantities, save a draft, delete it, or confirm the shipment. Cancelling the order needs Edit Orders |
| Orders / Manage Proof Of Delivery | Choose a program and a requesting or supplying facility, then find shipped orders, open their proof of delivery or print it. Needs Manage Proof Of Delivery, View Proof Of Delivery or Edit Shipments |
| Orders / Proof Of Delivery | Record accepted quantities, rejection reasons, VVM status and notes per lot, then who delivered and received the stock and when. Save it, print it, or confirm it, which adds the accepted stock to the receiving facility. Editing needs Manage Proof Of Delivery for the receiving facility and program |
| CCE Management / CCE Inventory | Pick a facility and program you may view, see their cold chain equipment with its functional status and RTM alerts, filter by status, and export it as a CSV file. Add Equipment opens a dialog in two steps: first the facility, program, type and make/model from the catalog, then identification, history, installation and functional status. Viewing needs the View CCE Inventory right for that facility and program; adding needs Edit and View CCE Inventory for it. View opens the equipment's details in a dialog, where anyone with Edit CCE Inventory for its facility and program can correct them. Update Status, from the list or the details, sets the functional status and shows the RTM alerts, which can be dismissed, with their history report; it needs Edit and View CCE Inventory for its facility and program. Transfer moves the equipment to another facility for anyone with Transfer and View CCE Inventory for its facility and program and for the new one |
| Profile | Open it from Account in the menu at the top right. Change your name, email and phone, see your roles, set up notification digests and change your password. Every signed-in user has one |
| Settings | Open it from Settings in the menu at the top right. Change the app name and logo, the colour theme and default appearance, and turn optional features on or off for everyone. Needs the Manage System Settings right; without it the menu leaves Settings out and the page says so |

Everything else is still in the existing UI, and the new UI's menu shows only the
screens above. More move over as they are rebuilt.

## Barcode scanning on stock screens

When scanning is enabled for your deployment, Adjustments, Issue, Receive and Physical Inventory
show a Ready To Scan indicator.
Scan a product's barcode with a hand scanner to add its product and lot. Scanning the same
product and lot again adds one pack to its quantity. Check the reason, quantity and date before
submitting. Scanning pauses while a dialog is open.

Issue scans match only lots with stock that have not expired, just like its product picker.

If a scan is refused, the indicator explains why. Check the barcode and the selected program,
then try again, or select the product and lot manually. Adjustments and Issue accept existing
lots only. Receive adds a lot it does not know as a new lot, without the Manage Lots right, and
refuses only a lot whose expiry date has passed. Physical Inventory can also add a new lot with
the Manage Lots right and confirmation. It asks before counting an expired lot and keeps the
lot's recorded expiry date when a barcode gives a different one. Each repeated scan adds one
pack to Current Stock.

## Signing in and out

Sessions are shared, with one exception.

| What you do | What happens |
| --- | --- |
| Sign into the old UI, then open `/v2` | Already signed in, nothing to do |
| Sign out of the old UI | If you signed in through the old UI, the new UI asks for your password again, over the page you were on. Sign in to carry on, or choose Log Out |
| Sign out of the new UI | The old UI signs out too. If a page has unsaved changes, it asks first |
| Change your password in the new UI | You are signed out of both, and sign in again with the new password |
| Leave the new UI idle for 30 minutes | It asks for your password over the page you were on. Sign in and carry on; nothing unsaved is lost |
| Open a link to a new UI page while signed out | You sign in, then land on that page |
| Sign out of the new UI while offline | It asks first, since you can't sign in again until you are back online |
| Forget your password | Forgot Password on the sign-in page emails you a link. It opens the old UI's reset page unless the server is set up to send it to the new one; both work |
| Sign into the new UI, then open the old one | **Asks you to sign in once** |

That last row is the exception. Signing into the new UI does not sign you into the
old one, so crossing over costs one login. Everything in the old UI then works
exactly as normal: the full menu, every page, no missing features.

The reason is that the old UI caches a large amount of permission data when it signs
in, and handing it only a session token leaves it unable to open most of its pages.
Giving it a genuine login is better than giving it half of one.

Signing out of the new UI signs you out everywhere, including in other browser tabs that
are already open. Your language choice is kept.

## Languages and direction

The new UI ships in English, Portuguese, Arabic, Spanish and French, and renders right to left in
Arabic. The existing UI has its own language list and its own switcher. The two do
not share a language setting yet, so you may need to set it in both.

## Reporting a problem

Say which UI you were in, since they behave differently and are maintained
separately:

- **Old UI**, anything under `/` with the blue header bar
- **New UI**, anything under `/v2/`
