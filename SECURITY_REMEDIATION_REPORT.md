# Security remediation — December 26, 2026

No public frontend publish. No records deleted, no tables or columns dropped, no credentials printed, no real payments or emails sent in tests.

## Applied

Two forward migrations were applied to the existing Lovable Cloud database and verified through metadata queries and signed-out API probes.

- Every existing overload of email enqueue/read/delete/move/dispatch/wake functions is backend-only, with a pinned search path. Queue schemas were already inaccessible to clients; queue records and auth-email triggers were preserved.
- Signup no longer grants dealer privileges from metadata. Dealer requests notify administrators; approval uses the existing User Management role editor. Existing role assignments were preserved; the existing dealer's historical approval cannot be determined from the stored roles alone and should be reviewed by an administrator.
- Current dealer/admin access governs auction creation, attached vehicle management and host-token issuance. Role changes suspend open-auction discovery and both legacy signaling and LiveKit authorization. Media reconciliation checks current access; the existing one-minute cleanup terminates ineligible rooms. Revocation is not an instantaneous physical-device guarantee.
- Auction creators cannot change price, dates, status, creator or suspension; vehicle edits are limited to approved hosts before the sale starts. Administrative overrides remain available.
- Subscription inserts and updates are guarded. Only trusted server processing or authenticated administrators can activate premium placement and badges. Public discovery filters visibility; owners retain read-own access to hidden listings.
- Stripe events are signature-verified when a signing secret is configured. Without one, the request supplies only an event identifier: the function retrieves Stripe's own event and ignores the caller's event contents. Current Stripe subscription state determines activation, including repeated or late events. User lookup is paginated.
- Checkout and billing portal redirect destinations use an explicit list of app origins, with the primary domain as fallback.
- Admins cannot lift or delete their own bans. The UI reports a refused reinstatement instead of falsely claiming success.
- Role lookup is signed-in/self-only; backend calls remain usable.
- Review and reply bindings cannot be moved by their authors; replies must still match the business owner.
- Public predicates were narrowed for businesses, auctions, vehicles, reviews and replies. Channel messages require a current account role, including update/delete paths for removed authors.
- Plaid token columns are inaccessible to all client roles, including admins. Own connection status remains readable through the existing safe view. Backend Plaid calls remain unchanged.
- Avatar listing is own-folder-only; direct public image rendering is preserved.
- Email addresses in Stripe and email-worker server diagnostics are redacted. Private send-log records remain backend-only.

Updated functions deployed: stripe-webhook, create-checkout, customer-portal, media-token, media-cleanup, livekit-webhook, process-email-queue.

## Checks

- 70 local PostgreSQL authorization/legitimate-flow checks passed against replayed migrations and platform stubs. No live rows were used for mutation tests.
- 44 application tests passed, including signature/event validation, trusted origins, log redaction and host-role boundaries.
- Production frontend build and platform typechecks passed. Modified server functions passed Deno checks; the email worker's pre-existing generic typing errors were corrected.
- Live signed-out probes refused queue manipulation, role enumeration, raw Plaid credentials and send-log reads. Public discovery returned 333 visible businesses and no hidden businesses.
- All 335 business records, three role records, three profiles and the existing message were preserved in verified counts.
- A direct avatar URL returned an image successfully. A read-only signed-in browser check opened admin User Management and rendered the profile avatar. Signed-out discovery, auctions and messaging pages were exercised.
- Forged Stripe events were refused with 400. Unauthenticated media/cleanup and unsigned LiveKit webhook requests were refused. A public-key email-worker call was refused with 403.
- Basic security scan rerun: no findings. Separate database advisor retains two intentional warnings for authenticated security-definer helpers (own-role check and validated auction creation), and three informational notices for deliberately server-only RLS tables with no client policies. No findings were suppressed.

## Remaining verification

- The deep code rescan runs asynchronously; do not interpret a clean basic scan as clearance of all deep findings. The initial result contained 22 code entries and 11 older database entries, several overlapping; the user's count of 24 did not match the raw stored entries.
- Live payment lifecycle, genuine Stripe event delivery, actual auth-email delivery, funded bidding and physical-device LiveKit revocation were not exercised. No real payment/email was initiated.
- Review the existing dealer role's historical approval. No existing role was revoked without a decision.
- Public frontend publication remains explicitly prohibited for this request.


## Approved dealer editing refinement — December 26, 2026

### What is actually applied

- The original `0004_security_hardening` migration and subsequent `0005` message-access change were verified against live Drizzle history hashes and live function/policy metadata. They were not merely saved files.
- The additive forward migration `0006_dealer_upcoming_auction_editing` is applied to the existing shared Lovable Cloud database; its function definitions were read back from the live database. No records were changed or deleted. The prior blanket dealer terms prohibition is now intentionally refined.
- Approved dealers can edit their own upcoming auctions' starting price and schedule before the existing start time and before any bid. New starts must remain in the future and ends must follow starts. All dealer auction and vehicle edits are locked after start or first bid.
- The existing ownership/approved-role policies stay in place. Ownership, status, suspension, creation timestamp and bid manipulation are prohibited for dealers. Authenticated clients still cannot call atomic bid placement or write bid totals. Administrator auction oversight remains available; unrelated vehicle administration was not broadened.
- Invoker triggers check protected terms after the auction UPDATE has acquired its row lock. Atomic bid placement locks the same auction; a bid waits and observes revised terms, or a dealer edit waits and is refused. A vehicle guard also locks the auction before editing/removing/attaching a vehicle, so bids cannot be removed by a concurrent vehicle change. Server clocks are checked with clock_timestamp(), not a transaction-start timestamp.
- A price-and-schedule editing dialog is available in preview. It uses the authenticated client's existing UPDATE path, sends only the three editable fields, and requires a returned saved row. Server refusals stay visible without false success; the page refreshes after saving. Missing bid-count information fails closed. A price reduction displays correctly.

### Verification

- **61 app tests passed**, including 17 dealer editing and validation tests.
- **104 local PostgreSQL checks passed**: 99 authorization/legitimate-flow checks and five assertions from four two-session/timing scenarios. Replayed migrations ran only in an isolated local database, never on live customer records.
- Allowed, revoked, suspended, unrelated dealer, customer, signed-out, already-bid, live, started-but-upcoming and ended cases passed. Price/date validation, ownership/status/bid protection, admin auction overrides and prior email/billing/Plaid/message/avatar repairs remain covered.
- Browser checks against simulated HTTP records exercised the actual Auctions screen: open/save, reduced price rendering, server conflict, first bid, live, ended, revoked, unrelated, admin and mobile form. No live record was altered by browser tests.
- The final platform typecheck passed and the production frontend build passed. Existing bundle-size advisory remains. No frontend publication, real emails or payments occurred.

### Current scanner results and limitations

- The basic database security scan rerun after this refinement returned **no findings**. This does not clear deep-code findings.
- The completed prior deep scan lists **14 entries**, is marked out of date, and did not include this refinement. The sale-terms finding is no longer listed. No findings were suppressed or manually cleared.
- Remaining entries: admin access to private profile fields; role lookup; reply-date manipulation; dealer visibility of bidder identities; former-host read access to hidden auctions; message backdating; hidden-auction broadcast metadata; map-tooltip script injection; delete/read/move email RPCs (three entries); administrator self-awarded business premium; reinstatement audit overwrites; hidden-auction bid totals.
- Live metadata and local tests contradict the old-snapshot role-lookup and email-RPC entries: anonymous execution is revoked, authenticated email execution is revoked, and role lookup is self-only. Those entries remain listed pending refreshed scanner verification, not suppression.
- The other newly reported findings were not silently changed during this narrowly scoped dealer-edit refinement. Several describe intended administration/owner-read capabilities and need an access-policy decision; others require separate defensive work, notably map tooltip escaping and timestamp integrity. The project is not claimed clean.
- Genuine separate-account/device acceptance, funded bidding, physical LiveKit behavior, actual email delivery and real Stripe lifecycle were not exercised. Safe tests used synthetic data and local database stubs. No approvals for this refinement are pending; public frontend publication remains prohibited.
