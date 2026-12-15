# Stock events

See [Workspace and lists](workspace-and-lists.md) for stock event editor layout and [Offline persistence and recovery](offline.md) for device work. The product lookups below refer to [Reference data](reference-data.md).

- Stock event screens choose products through `EventKindConfig.products`: Adjustments, Issue and
  Unpack read legacy's v2 stock list and resolve its cards' products and lots through the id
  lookups in [reference data](reference-data.md); Receive pages approved products and offers every lot of the picked product's
  trade item. Stock-card filters take `(cards, today)`; Unpack keeps expired kit lots.
- Every event kind sets `columnFit`, `measuredFitKeep`, `products`, `print`, `newLots`,
  `download`, `drafts`, `contents`, `confirmation`, `scanning`, nullable `reasons` and nullable
  `eventOrigin`. `lockedDefaultReason` fixes the Issue and Receive reason. `stockCardPickerExpiry`
  shows expiry for Issue, and `keepStockCardBatchField` keeps the Adjustments batch picker visible.
  `reasonComments` enables reason remarks. `counterpartyCommentName` restricts comments to named
  assignments that also allow free text.
  Components read policies, never kind names. Unpack has no routes in this fork. Its retained code
  expands fresh kit contents, verifies runtime reason ids against the reasons list,
  uses simple confirmation and omits
  origin/signature. Other kinds keep signature confirmation; Issue and Receive retain printing
  and Receive retains new lots.
- Picker and editor text comes from kind copy, including `noProducts`. Receive's empty unfiltered
  list describes approved products; a typed search with no hits keeps No Matching Products.
  Stock event discard guards pass `pending` during refresh and posting.

## Barcode scanning

Behind `GS1_SCANNING`, compose `useBarcodeScan` and `ScanStatus`. The GS1 parser and stock
resolver live in `src/lib/`. Pause while dialogs are open, check cancellation before applying
pending results, and abort on unmount. Each screen supplies its own lot policy. Stock event
scanning follows the kind policy; Unpack keeps it off, as legacy.
