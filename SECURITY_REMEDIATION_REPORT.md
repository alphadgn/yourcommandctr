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

### Scanner results at that time (superseded by the section below)

- The basic database security scan rerun after this refinement returned **no findings**. This does not clear deep-code findings.
- The completed prior deep scan lists **14 entries**, is marked out of date, and did not include this refinement. The sale-terms finding is no longer listed. No findings were suppressed or manually cleared.
- Remaining entries: admin access to private profile fields; role lookup; reply-date manipulation; dealer visibility of bidder identities; former-host read access to hidden auctions; message backdating; hidden-auction broadcast metadata; map-tooltip script injection; delete/read/move email RPCs (three entries); administrator self-awarded business premium; reinstatement audit overwrites; hidden-auction bid totals.
- Live metadata and local tests contradict the old-snapshot role-lookup and email-RPC entries: anonymous execution is revoked, authenticated email execution is revoked, and role lookup is self-only. Those entries remain listed pending refreshed scanner verification, not suppression.
- The other newly reported findings were not silently changed during this narrowly scoped dealer-edit refinement. Several describe intended administration/owner-read capabilities and need an access-policy decision; others require separate defensive work, notably map tooltip escaping and timestamp integrity. The project is not claimed clean.
- Genuine separate-account/device acceptance, funded bidding, physical LiveKit behavior, actual email delivery and real Stripe lifecycle were not exercised. Safe tests used synthetic data and local database stubs. No approvals for this refinement are pending; public frontend publication remains prohibited.


## Remaining defensive fixes, December 26, 2026

No public frontend publish. No records, tables or columns removed. No real payments or emails, no offensive testing, no secrets or personal data printed.

### Applied to the live backend (shared by preview and the public site)

- Migration `0007_remaining_defensive_fixes` (forward only).
- Server functions redeployed: media-token, media-cleanup, livekit-webhook.

### In preview only, takes effect on the public site after publishing

- Map labels are drawn as text.
- The app reads your own private profile through `my_profile()`.
- Clearer messages for an already-lifted ban and for a business name containing `<` or `>`.

### Proposed, not applied

- `supabase/tests/security/proposed_profile_phone_lock.sql`: stops administrators (and every direct table read) reading `profiles.phone`. The published frontend reads the owner's phone from the table, so applying it now would break profile loading there. Apply it through a migration after publishing. Rehearsed locally: the full test suite passes with it.

### The 14 entries in the current deep scan (dated 18:22 UTC, before these fixes)

| # | Entry | Status | Evidence |
|---|---|---|---|
| 1 | Admin reads private profile details | **Partly fixed** | Live: location columns unreadable by app users. Phone remains readable until the proposed lock is applied after publishing. |
| 2 | Anyone can check admin roles | Already fixed, verified | Live: signed-out execute false; function answers only for the caller. Local: "user cannot discover who is admin", "anon cannot look up roles". |
| 3 | Reply dates can be falsified | Fixed | Live trigger `set_review_response_timestamps`. Local: "a reply date cannot be chosen or changed". Review dates covered too. |
| 4 | Dealers link bidders to offers | Fixed | Live policy: own bids, admin, or the winning bid on the dealer's own ended auction. Local: bidder-visibility checks before and after the end. |
| 5 | Former hosts view hidden auctions | Fixed | Live policy has no creator exception. Local: "a former host loses the hidden auction and its data". |
| 6 | Members can backdate messages | Fixed | Live trigger `set_message_timestamps`. Local: send, edit and admin-edit cases. |
| 7 | Hidden auction broadcast details | Fixed | Live policy follows auction visibility; suspended auctions get no viewer or host token. Local: signed-out and former-host checks; app test for the token rule. |
| 8 | Code injection through map labels | Fixed in preview; **blocked on the public site** | Preview browser check: markup shows as text. Live constraint rejects `<` and `>` in business names (0 existing names contain them), closing the published map's path. Publish to ship the text-only label. |
| 9 | Delete queued email | Already fixed, verified | Live: signed-out and signed-in execute false, service only. Local: "user cannot delete queued mail". |
| 10 | Read queued email | Already fixed, verified | Same grants. Local: "anon cannot read queue", "user cannot read queue". |
| 11 | Admin awards own business premium | Fixed | Live trigger refuses create, switch-on and take-over. Local: five admin cases. |
| 12 | Reinstatement records overwritten | Fixed | Database stamps who and when once; no rewrite or delete by app users. Local: eight ban-history checks. |
| 13 | Hidden auction bid totals | Fixed | Live policy follows auction visibility. Local: hidden and restored cases. |
| 14 | Remove queued email (move to dead letters) | Already fixed, verified | Live: signed-out and signed-in execute false. Local: "user cannot move queued mail". |

No entry was ignored, suppressed or manually marked fixed. The deep scan is the independent re-check.

### Earlier rounds

The first deep scan's 22 code and 11 database entries are not retained one by one (the scanner keeps only its latest results), so they are reconciled by the categories recorded then. All were re-exercised by the local suite on the migrations replayed through 0007.

| Category | Current evidence |
|---|---|
| Email queue functions and overloads, fixed search_path | Live grants above; local queue tests |
| Subscription, premium, badges | Local owner, billing and admin tests |
| Dealer approval, hosting, revocation, media tokens | Local revocation tests; app tests |
| Sale terms and bid manipulation | Local editing and concurrency tests |
| Self-unban | Local ban tests |
| Role lookup | Entry 2 |
| Business visibility expiry, reply binding | Local tests |
| Bank secrets, removed collaborators, avatar listing | Local tests |
| Public read policies | Narrowed further by entries 4, 5, 7, 13 |
| Log redaction, redirect origins | App tests; unchanged |
| April findings: public bids, self-assigned admin, private channels, public messages, client-set subscription | Covered by the rows above and the live policies |

### Verification

- 63 app tests passed. 136 local authorization and concurrency checks passed, also with the proposed phone lock. Typecheck and production build passed.
- Preview, signed in as the administrator, read-only: owner-only profile read returned one row, user list loaded, map label showed markup as text with stubbed map data, no failed requests.
- Unauthenticated media-token and media-cleanup calls returned 401. Record counts after the migration: 335 businesses (267 premium), 1 message, 3 profiles, 3 roles.
- Basic security scan: no findings. Database advisor: three signed-in security-definer notices (`has_role`, `create_auction_with_vehicle`, `my_profile`, each limited to the caller or validating the caller's role) and three deliberately server-only tables. Performance advisories were not addressed.

### Outstanding and behaviour changes

- Publish, then apply the phone lock.
- Administrators can no longer switch premium on for businesses they own. National parts and insurance listings stay on the map regardless; a hidden listing in another category cannot be re-listed by its admin owner.
- Dealers can read only the winner's account identifier after the end; the app has no winner screen.
- Noticed, not changed: an administrator's edit of another member's name does not save (no such permission exists), and ordinary members cannot read each other's names, so chat and reviews show a placeholder. Any owner can change a listing to a category that is shown free.
- Unverified: live payments, email delivery, funded bidding, physical-device video, and the existing dealer account's historical approval.


## Deep scan returned at 20:37 UTC — follow-up

The scan ran against saved revision `8fdf91b`, before final commit `1b5ee19`; its result is marked out of date. It lists 12 entries, not a clearance of the current code. No findings were suppressed or manually cleared.

| Returned entry | Reconciliation |
|---|---|
| Former members can change profile names | New applicable gap: fixed by forward migration `0008_removed_account_write_lock`. Role-less accounts cannot add/change/remove profiles, businesses, reviews or replies, upload/update avatars, or bid. Current members keep these paths. |
| Anyone can put a business on the map | Business-policy decision pending: free categories have intentionally immediate visibility. Asked whether free listings should be open to all signed-in members or only administrators. No policy changed on this point. |
| Backdated reviews | Already covered by `set_review_timestamps` in 0007; synthetic test passed. |
| Role lookup; email delete/read/move | Old snapshot claims contradict live grants and tests documented above. No redundant grants added. |
| Backdated replies/messages; map labels; self-premium; reinstatement overwrite | Old snapshot claims; fixes documented above remain applied/verified. |

Recheck: 149 local authorization/concurrency checks passed through 0008; basic scan returned no findings. All 335 business rows remain. The latest platform typecheck passed. No public frontend publish, real transactions or emails.

A new deep scan was requested but the tool refused because the previous scan had just finished. It instructs the user to start a scan in the Security view. A current-revision deep result remains outstanding.


## Approved free-listing restriction and directions (21:06 UTC)

Applied forward migration `0009_administrator_free_listings`. Live trigger metadata confirms `protect_free_listing_creation` is installed. Only existing administrators (including the owner through existing admin permissions) may insert parts_store, auto_parts_new, auto_parts_used or insurance_provider listings, or convert a listing into those categories. Existing owners may edit contact details; paid registration and trusted billing remain unchanged. Live business count remains 335. This resolves the free-listing decision above; no separate super-administrator role was invented.

Business addresses in Discover cards, map popups, profile business cards, and both title-provider screens now link to directions using the displayed address. Links preserve business phone visibility and safe text rendering. The title-provider card still opens the full list while its address opens directions independently. Universal Google Maps directions links provide a web fallback; native app handling depends on the device.

Verification: 65 app tests passed; the complete local authorization/concurrency suite passed with 0009, including all four restricted categories, conversion denial, existing-owner edits, admin creation and public discovery. Latest platform build entry is build OK. Browser checks with synthetic listing responses exercised desktop Discover address clicks, map popup links, mobile title-provider links, and independent provider-card navigation. Profile directions were not checked in a signed-in browser; physical-device map-app handoff remains unverified. No public frontend publication, production test listings, real transactions or emails. Prior deep-scan status remains unchanged; no new scan was requested for this narrow change.


## Personal phone privacy, Option B (2026-12-26, 21:21 UTC)

Member (profile) phone numbers only. Business listing phones and addresses are unchanged and public.

### Live now (backend, shared by preview and published site)
- Migration `0010_phone_privacy_access_audit`: append-only `phone_access_audit` (actor, target, server time, controlled reason, action, outcome, step-up time; no number, token or free text) and `member_phone_access()`, executable by the backend role only. Lookup and log insert are one transaction.
- Function `member-phone`: active admin gets last four digits for one account; full number only for the account named by the `FOUNDER_USER_ID` secret, which must also be an active admin, with an authenticator (TOTP) code no older than 2 minutes, usable once, and one of four reasons. Refusals are logged. Signed-out, public-key and forged-token calls return 401 (no account to log).
- `FOUNDER_USER_ID` is not set, so every full reveal is refused.

### In preview only (waits for publish)
User detail dialog (30-second display; cleared on navigation, sign-out, account change, backgrounding, window blur; late replies discarded; nothing stored), two-step setup and account ID on the admin Profile page, authenticator code on password reset.

### Staged, not applied
`supabase/release/phone_read_lock.sql` (replaces the earlier proposed file). The published bundle, inspected today, still selects `name, business_name, avatar_url, phone` from `profiles`; applying the lock now would break its profile load.

Release order: (1) owner publishes; (2) confirm the published bundle calls `my_profile` and no longer selects `phone`; (3) owner approves; (4) apply the file as a forward migration; (5) confirm `has_column_privilege('authenticated','public.profiles','phone','SELECT')` is false. Open tabs running the old bundle need a reload. Rollback: `GRANT SELECT (phone) ON public.profiles TO authenticated;`.

**Until then, any signed-in admin can still read full member numbers directly through the data API, without a log entry.**

### Founder setup
1. In the preview, sign in as the founder's admin account and open Profile.
2. Under Two-step verification choose "Set up authenticator app", scan the code (also on a second device as backup), enter the 6-digit code.
3. On the same card, copy the account ID.
4. In the Lovable editor open More, then Secrets, add `FOUNDER_USER_ID` with that ID as the value.
5. Admin, Manage Users, eye icon on a member, choose a reason, enter a new code, "Show full number".

Do step 2 before step 4: until an authenticator is enrolled, whoever holds the password could enrol their own.

### Verification
- 219 local database checks, synthetic accounts: ordinary user, owner, admin, founder, founder without admin, unconfigured, invalid reason, missing/failed/stale/future/reused step-up, revoked privilege, log immutability, log-failure fail-closed, simultaneous reveal, old published queries before and after the lock, admin user directory, public business directory.
- 80 app and function tests; app and function type checks; production build OK.
- Browser checks with a made-up session and a fully stubbed backend: admin and founder views, time limit, hide on leaving, rejected code, two-step setup, password reset, phone-sized screen.
- Live: metadata confirms grants and triggers; log is empty; 3 profiles (1 with a phone), 335 businesses (59 with a phone). Basic security scan: no findings. Advisor: the new log table adds an intentional "RLS without policy" notice.

### Limitations
- Not exercised live: authenticator enrolment and a real founder reveal (no real account or ID was used; no authenticator is enrolled).
- The published password-reset page cannot ask for an authenticator code, so an account with two-step verification must reset its password from the preview until publication.
- No in-app recovery for a lost authenticator and no in-app log viewer.
- An admin can look up last four digits one account at a time; each is logged, with no rate limit.
- A number already on screen can be photographed or copied by the viewer.
- Backend operators with direct database access are outside these controls.
- Noticed, not changed: opening `/admin/users` directly or reloading it redirects home before the role loads.

