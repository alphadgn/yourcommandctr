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
