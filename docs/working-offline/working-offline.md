# Working Offline

Adjustments, Issue and Receive can use downloaded data, save drafts and submit events without a
connection. Home, Offline Events, downloaded home-facility Stock On Hand, saved Stock Cards and
Physical Inventory drafts opened online on this device also open offline.
Saved requisitions and saved approval batches also reopen offline. Transaction History, other
stock pages, administration, printing and PDF downloads need a connection.

## Before You Disconnect

Sign in while connected, using the browser and device you will take with you. Downloads run in
the background without stopping your work. Keep the app open until the download finishes. The
sidebar reports download progress and failures at every width. Offline Download Incomplete stays
visible if the connection is lost before downloads finish. Reconnect to finish; Retry is available
while connected. A previous complete download stays available. While the app stays open and
visible, older stock downloads refresh automatically. Receive products download at each sign-in,
including signing in again after a session expires. Reloading reuses a complete product list. Failed downloads retry
after increasing waits, up to 30 minutes. Retry or reconnecting starts another attempt without
waiting for that delay.

Event times use your deployment's time zone. If the app cannot load that setting, it
keeps the last known zone. Without a saved zone, it shows a notice and uses UTC until the
setting is available again.

The app downloads only your home-facility programs where you have permission to view Stock
Cards. Each download holds the stock and the places you can send stock to or receive it from.
Receive also downloads its approved products and lots. Adjustments, Issue and Receive work
offline for those programs where you also have permission to make that event. Programs at other
facilities are not downloaded. A downloaded program is a snapshot of stock at download time. The
app cannot download new data while disconnected. Wait for downloads to finish and check the
sidebar for failures before leaving.

Offline, the Adjustments, Issue and Receive program lists mark programs you cannot use as Not
Downloaded and explain why: you lack permission to view Stock Cards, the device holds an older
download, or the program has not been downloaded yet. Reconnect to download it.

A disconnected icon marks pages that need a connection. Selecting one while offline opens
Connect To Open This Page; Close returns to the item you selected.

If a page cannot load offline because part of the app was not saved on this device, Not
Available Offline appears. Try Again reloads the app from the device, which usually opens the
page. Other errors show the normal error page, offline too, and Try Again loads the page again.

## Saved Requisitions

Open a requisition or approval batch while connected to save a complete copy automatically.
Wait until saving finishes and check the Offline marker in View or Approve. Copies belong to
this user, browser and deployment. A clean copy does not count as unsynced work. Earlier copies
and edits stay intact if a download or device save fails; reconnect and use Try Again.

View's Offline Only filter searches saved copies. If you disconnect while viewing online results
in View or Approve, those results stay visible with a notice showing when they loaded online.
Approve also shows the list it last loaded online in this browser tab when you open it offline.
In those lists, View on a requisition marked Offline: Yes opens its saved copy; on any other
requisition it explains that the page needs a connection.
Searching, changing a filter, paging or sorting while disconnected switches to saved copies,
unless Approve already loaded that page online in this tab.
Facility, program, status, initiated dates and sorting apply before paging. If Approve has no
online list in this tab, select a program in Filters to see its saved approvals offline.
The saved-time notice describes a snapshot; status and approval rights may have changed since
it was saved. Saving a batch checks which records are still in your approval list. Eligible
records are saved even if another record is no longer awaiting your approval. Those columns
stay read-only and are excluded from the total for all facilities.
If approval access is refused, the data and edits stay on this device, but batch reopening needs
a new online verification. Removing a saved approval grant also requires online verification.
Submit, Authorize, Approve and Reject refresh or remove saved copies to match the new server
state. Delete, Skip, Convert To Order and Release Without Order remove the affected copies.
Confirmed approvals update the saved status; completed approvals reopen with read-only quantities.

Reopen a saved requisition to edit its lines, patients or comments. Eligible Add Products choices
are saved with that requisition. Edits save automatically on this device. Reopen a saved batch
to edit its quantities. Save/Sync With Server and server transitions still need a connection;
reconnecting never sends these edits automatically. A batch-only Offline marker offers the
saved batch and does not promise a single-requisition copy.

View's Remove From This Device asks for confirmation and keeps the server requisition. If there
are unsynced single-requisition edits, the warning says that removal discards them too. Batch
quantities and uncertain approval attempts block removal until reviewed. A changed copy requires
a new confirmation. Other open editors stop saving after removal and ask you to reload. Opening
the requisition online later can save a new copy.

Old device edits without a complete copy remain on this device. Connect and open their
requisition before trying to reopen it offline. Existing conflict and Update controls protect
edits based on an older server version. Device copies require HTTPS or a trusted local origin;
plain HTTP keeps the existing online-only policy.

## Drafts And Submit Offline

Open Adjustments, Issue or Receive and choose a program. Edits save automatically. Wait for
Saved On This Device before closing the browser. When the editor's stock comes from the device,
a notice shows when it was downloaded. It starts with You're offline, or with Can't reach the
server when you are connected but the server does not answer. If saving fails, keep the page
open and use Retry. A failed save is not confirmation that your latest edits are stored.

Reopening the same deployment in the same browser profile restores the draft for the same
signed-in user. Archived Copies lets you restore or delete saved copies. If another tab has
changed the draft, choose Load Saved Draft or Keep An Archived Copy. The app stops the stale
save so one tab cannot silently replace the other tab's work.

Submit Offline validates the lines and asks for your signature. Confirmation saves a frozen
event on the device. Event Queued confirms that it is stored, then Stock On Hand opens for that
facility and program. It shows the downloaded stock, which has not changed yet, and a note that
the event is waiting to sync. Issue and Receive do not offer printing for a queued event.
Further events start a new draft. Quantities are checked against the downloaded stock only;
queued events do not reduce it, so the server may refuse an issue that would leave too little
stock.

Receive lets you search downloaded approved products, including products with no stock yet, and
choose their downloaded lots. If you have permission to manage lots, Add New Lot also works
offline. Type the lot code and optional expiry date; the lot is saved inside the event and
created by the server when it syncs. Refreshing data keeps typed and scanned new lots.
If a downloaded lot already uses that code, choose it from the Lot Code list. If another receipt
on this device uses the code with another expiry, use the expiry shown in the message.

While connected, Submit uses the same device queue. The success message appears only after
the server accepts the event and the app records that result. Acceptance opens Stock On Hand.
There is no offline print offer. If sending cannot start promptly, the app confirms Event Queued
and opens Stock On Hand too. Keep the app open for the queued event to sync.
Other tabs recognize an upload in progress, so the same event is not sent twice.

Stock On Hand shows downloaded home-facility stock with the same download notice. Search by product
name, code or lot and open a Stock Card from its View action. Queued events do not change
those balances until they sync and stock is downloaded again. Other facilities need a connection.

View a Stock Card while connected to save its full history on this device. The app keeps the
viewed home-facility histories for your user until a newer view replaces them. Offline, a card
without saved history shows its downloaded balance and asks you to connect to view history.
Saved history shows its own download time. A newer stock download supplies the balance without
older history lines, even when the balance and active state still agree. Missing downloads show
Not Available Offline. Reconnect to refresh stock and open histories you need.

## Physical Inventory

Before disconnecting, open the draft online in the browser and device you will use for counting.
Wait for its products and reasons to finish loading. Only drafts opened online on this device
are available offline; others show Not On This Device. You cannot start a new draft without a
connection.

Offline, you can enter counts and reasons, use Add Products and add new lots if you have
permission to manage lots. Scanning is off. Edits save automatically on this device. Wait for
Saved On This Device before closing the browser. Counts remain on the device after sign-out
and are available when the same user signs in again. If the draft changes in another tab,
choose Load Saved Draft to use that tab's counts, or Keep My Counts to replace them with yours.

Save and Delete need a connection. Submit checks the counts first, then asks you to connect
before submitting. Nothing is sent automatically when the connection returns. The page keeps
your counts; reopening the draft online refreshes its stock balances.

Earlier Counts On This Device means this device has edited counts for a draft that is no longer the
current server draft. Those counts are kept separately and are not sent to the server or offered
in the offline draft list. Discard Earlier Counts asks for confirmation and removes that
earlier device copy. It does not delete the current server draft.

## Requisition Drafts

Complete saved requisitions reopen offline in the same browser profile for the same user.
Edits save automatically. Wait for Saved On This Device before closing the browser. A device
draft from an older app version may need an online open first to obtain its complete baseline.

Save/Sync With Server, Submit and Authorize need a connection. Saved On This Device confirms local
storage; Save/Sync With Server sends your changes to the server. Changes are not sent automatically
when you reconnect.

If the server copy changes while you have local edits, use Recover Edits to keep your changes
alongside changes made on the server. If both versions changed the same field, choose which
value to keep in Resolve Changed Fields. Update asks for confirmation, then replaces your local
edits with the latest server copy.
Keep the page open if saving fails and use Retry before leaving.

## Reconnect And Review Offline Events

Keep the app open when you reconnect. Events send one at a time after fresh access checks.
If Sign In To Sync appears, connect and sign in again as the same user. An expired session
keeps your downloaded data, drafts and events available for local work.

Open Offline Events directly below Home in the sidebar. Its badge counts queued events, uploads
in progress, unknown results and unresolved refusals, including held work. The Adjustments,
Issue and Receive program lists also link there when events are waiting or need review.

The page has three tabs:

- Pending Events lists the Pending Event, Facility, Program, Details, Date and Status of work
  waiting to send. Waiting means another event for the same facility and program needs
  attention first. Held means this event cannot send because access or its saved draft changed.
  View Details explains why a Held event is paused.
- Synchronization Errors lists Pending Event, Facility, Program, Details, Error Message, Date
  and Failed At. Refused, Stock Changed, Needs Review and Copied For Correction events appear
  here. Needs Review means the server's answer is unknown, so check before sending again.
- Synced lists Pending Event, Facility, Program, Details, Date and Synced At for recorded
  events.

Details shows how many items an event has. Select it to see each product with its lot, where
it was issued to or received from (or the reason for an adjustment) and the quantity, so events
of the same program can be told apart. Long events scroll inside that list.

On phones, each event has its own card with the same details. Filters offers Pending Event,
From and To on every tab. Dates match any line in an event and include both ends of the range.
Clear Filters shows all events in the current tab. Filters stay selected when you switch tabs.

Choose View Details in the row menu or card to see every line in full. Details also offers
Transaction History and recovery actions. Remove asks for confirmation before removing an
unsent event or hiding a synced event. Dismiss asks for confirmation and hides a refusal while
keeping its history. Retry returns a refused event to Pending Events; Copy For Correction opens
an editable copy instead.

- Queued means waiting to send. You may remove an event that has never been attempted, after
  confirmation. Removing it does not change server stock.
- Sending means an upload is in progress. Keep the app open and wait for its result.
- Refused means the server rejected the whole event. Review the full reason. Choose Retry in
  the row menu, phone card or details to send the same event again, without changing it or
  confirming again. It waits in Queued until connected with a valid session and permission.
  Success shows Synced; another refusal shows the new reason. Refused events only retry when
  you choose Retry. Copy For Correction instead makes an editable copy and keeps the original
  refusal; that original can no longer be retried. A stock-changed refusal can include backdated
  movements that would make a later balance negative.
- Needs Review means the app did not receive a reliable result. The server may have recorded it.
  Later events for that facility and program wait; other programs can continue.
- Synced means a server acceptance was recorded. Marked As Recorded By You identifies a
  manual decision rather than a server answer.

For an uncertain event, check Stock Cards and Transaction History while connected. If you
lack access, ask someone with access to check before choosing. It Was Recorded records your
choice without sending again. Send Again requires a warning because it may record the event
and change stock twice. Cancel leaves the event waiting for review. Reconnecting or restarting
never authorizes an automatic resend of an uncertain event.

## Log Out And Keep Work

Log Out warns about work saved only on this device, even while connected. Stay Logged In
keeps access. Confirming Log Out retains committed work, but signing in again needs a
connection. Only the original user can resume that user's work in the app.

Device work does not move to another computer, browser profile or deployment. Do not clear site
data, uninstall the browser or use private browsing for work you need to retain. Browser storage
is not a backup. A lost device or browser eviction can remove unsynced work.

## Limits And Support

Offline downloads and automatic sync require Web Locks and a secure connection, normally HTTPS.
Without Web Locks, connected reads and device draft saving still work, but downloads and
uploads are disabled with an explanation. Even connected Submit remains queued until you use
a supported browser environment with access to that same device database.

Browser quotas, low free space, privacy settings and storage eviction can interrupt saving.
Safari can also remove inactive sites' stored data through its tracking prevention policies.
The app does not request persistent storage and cannot promise a retention period. Sync work
regularly, and resolve warnings before removing any site data.

If saving fails, keep the editor open, free space without clearing this site's data and retry.
If a download fails, reconnect and retry; an older complete copy remains usable. If sync is
paused by changed access or a changed draft, review the event and ask support to check access
or the retained draft. Do not repeatedly submit a second copy to work around an uncertain
result. Give support the facility, program, event time and displayed status, without sharing
your password or access token.

Accepted receipts remain for 30 days. Pending events, archived copies and refusals are not
removed automatically. The server's history remains separate from the device's recent receipts.
