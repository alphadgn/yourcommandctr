# Cleanup and phone app (2026-12-28, preview only)
- [x] Delete the Ethio Tow listing; remove personal phone numbers and their screens.
- [x] Active Auctions counts only live auctions; close the finished Camry auction.
- [x] Profile Security Settings opens two-step verification; sign-in asks for the code.
- [x] Replace made-up home page figures with real counts; remove the always-"operational" status panel.
- [x] Phone app (Expo): created with AutoHub colors, fonts, icon and a first screen; sign-in packages added.
- [ ] Phone app, next message (waits for the app's backend connection file, created at the start of the next run): sign-in with two-step code, nearby businesses, auctions, messages with report/block, account deletion and legal links.
- [ ] After publishing: remove the old member phone service (member-phone) with the other old services.

# Admin and Upgrade fixes (2026-12-28, preview only)
- [x] Side-menu Upgrade: hide for current subscribers, open checkout otherwise.
- [x] Member details show the member's public business numbers.
- [x] Search and screen-sized scrolling list for admin business lists.
- [x] Run Scan Now performs real checks.
- [x] Scan also runs every 6 hours, with saved results (owner chose this).
- [x] Re-check the Discover list scrolling from the recording.
- [x] 149 app tests, database rule tests, build and phone/desktop preview checks. Checkout page opens (no payment made).
- [ ] 6-hour scan starts only after the owner publishes.
- [x] Phone privacy lock no longer needed: personal numbers are not kept.
- [x] Profile's Security Settings button opens two-step verification.

# App store readiness (2026-12-28)
Confirmed: public contact support@yourautocc.pro; operator name "Your Automotive Command Center".
- [x] Privacy Policy, Terms, public account-deletion page and links (drafts; owner should have them reviewed).
- [x] In-app account deletion (backend function and screens). A real deletion has not been run on the live backend.
- [x] Report and block for messages and reviews, admin report queue, word filter.
- [x] 142 app tests, local database rule tests, build and desktop/phone preview checks.
- [x] TanStack Start upgrade (preview only, not published): 17 page addresses, 6 sign-in guards, theme and 142 tests carried over; six app-only services moved to server functions, seven kept as Edge Functions. Signed-in subscription check verified; checkout, billing portal, bank link and bidding were not exercised live.
- [x] Mobile app added (screens continue above).
- [ ] After the owner publishes and is confident: remove the six old deployed services (only on request).
- [ ] Before submission: set up the support@yourautocc.pro mailbox (owner); publish the preview (owner).
- [ ] Before submission: bank verification still uses Plaid's test mode; signup without a name shows the email on posts.
- [ ] Found: bids on an approved broker's auction are refused (place_bid_atomic still allows only dealer/admin hosts). Offer to fix.

# Compact Discover listings (2026-12-28, preview only)
- [x] Limit the listings window to at most three cards, capped for small screens, and allow page scrolling at its boundaries.
- [x] Verified desktop and 440px/320px phones: all 13 real nearby listings retained, three-card/screen cap, last listing reachable, page top/bottom, phone boundary wheel scrolling, search reset and empty state. All 134 tests and build checks passed; no listing edits or publication. Physical iPhone Safari remains untested.

# Light/dark mode and pill-toggle correction (2026-12-27, preview only)
- [x] Add a shared theme toggle at the top of authentication and normal pages; preserve the dark default.
- [x] Keep toggle tracks elongated on touch screens and circular thumbs sliding horizontally.
- [x] Verify desktop and 440px/320px touch-phone checks: both tracks stay 44×24px with 20px circular sliding thumbs, light/dark switching on sign-in and Home, keyboard use, and no horizontal overflow; 134 regression tests and build checks passed. Physical iPhone Safari remains untested; nothing published.

# Sign-in recovery and free page scrolling (2026-12-27, preview only)
- [x] Hide the recovery container until a failed sign-in; clear it on tab changes.
- [x] Remove competing page scroll areas while preserving navigation and intentional service containers.
- [x] Verify 1280×1800, 440×796 and 390×667 browser checks, including viewport resizing, navigation reset, recovery with mocked requests, category row and internally scrolling service list; 132 tests and build/typecheck passed. No publication or real emails. Physical iPhone Safari remains untested.

# Discover radius and Auto Transport (2026-12-27, preview only)
- [x] Apply radius to every category; show location status and re-fit filtered map, including empty results. Unknown distances do not fall back to nationwide results.
- [x] Add Auto Transport without duplicate choices or listing edits; registration checked without submission.
- [x] Verify 129 tests, build OK, desktop/mobile 50-mile checks using real permitted listings (13 near Atlanta), all 14 synthetic category cases, ten-card scrolling and denied/unavailable location states. No frontend publication.

# Service scrolling and approved hosting (2026-12-27)
- [x] Limit Discover’s list to ten cards with internal scrolling; desktop/mobile retain all 324 visible listings and scroll to the last card.
- [x] Enforce explicit broker approval across auction creation and media access; preserve viewer-only joining and dealer edits. Administrators oversee, never stream.
- [x] Verify 112 regression tests, eleven synthetic media-handler cases, five frontend role/approval cases and build. No real bids or account changes.

# Complete service choices (2026-12-27, preview only)
- [x] Add missing body repair, lockouts/locksmiths, glass repair, tires and local-auction choices without duplicate categories.
- [x] Expose existing brokers and dealerships in Discover; keep mechanical repairs under repair shops.
- [x] Verify 13 unique registration choices, new filters, desktop/mobile wrapping, search rules, 110 regression tests and build.

# Approved SEO foundations fixes (preview only)
- [x] Add a public-page sitemap and reference it in crawler rules; exclude private/account pages.
- [x] Link the existing favicon without changing branding.
- [x] Verify preview delivery and record the two corrected SEO findings; public publication awaits user approval.

# Phase 2 LiveKit
- [x] Establish recoverable source checkpoint and verify LiveKit credentials with official SDK.
- [x] Implement secure media authorization, webhook reconciliation, and server-side lifecycle cleanup.
- [x] Replace legacy auction media transport; add voice rooms and HLS playback.
- [x] Correct text history and remove fabricated media activity while preserving existing features.
- [x] Run regression, deployed-function, and browser checks; provide PHASE2_REPORT.md.
- [ ] Receive real signed LiveKit webhook after user configures delivery.
- [ ] Physical-device, real external HLS source, separately authenticated viewer, and funded-bidding acceptance checks require user devices/accounts/source/funds.
- [ ] Public frontend publication awaits report review and explicit user approval.

# Security remediation
- [x] Apply forward access-control migrations, preserve existing rows and public discovery.
- [x] Deploy defensive payment, media and email functions; no frontend publication.
- [x] Exercise local authorization tests, app tests, build, signed-out endpoints and admin read-only screens.
- [x] Receive and report the completed deep scan: 14 findings remain listed; database-snapshot entries need refreshed verification.
- [ ] Live payments, actual email delivery and physical LiveKit revocation remain untested by design.

# Dealer auction editing refinement
- [x] Verify original security hardening was applied and apply forward dealer editing guards.
- [x] Add price/schedule editing UI and verify allowed and locked states.
- [x] Run authorization, concurrency and application tests, check build, and report scanner results.

# Remaining defensive fixes (2026-12-26)
- [x] Map labels, server timestamps, ban history, self-premium, profile/bidder privacy, hidden auction access.
- [x] Local regression tests, typecheck, build, basic scan, report reconciliation.
- [ ] Current-revision deep scan: earlier result was stale; immediate retry refused. User can start it in Security.

- [x] Fix removed-account writes and bidding; verify 149 local checks and basic scan.
- [x] Apply the approved administrator-only free-category creation restriction and verify existing listings.
- [x] Make business addresses open directions across listing screens and map popups; verify links.

# Personal phone privacy, Option B (2026-12-26)
- [x] Add audited server access (masked / founder reveal with MFA) as forward migration and function.
- [x] Preview UI: user detail, founder reveal, two-step verification, password reset with a second step.
- [x] Synthetic database, function, app and browser checks; report live vs staged.
- [x] Superseded: personal numbers removed, no founder reveal needed.


# Map, Join Auction and business search (2026-12-26, preview only)
- [x] Map: OpenStreetMap tiles with tile-failure notice; pin only verified points; branch chooser; admin correction form.
- [x] Imported parts and insurance listings (332) shown and pinned without verification; other categories still need it.
- [x] Join Auction viewer-only for every role; separate Host & Manage entry; server host grant needs hosting mode.
- [x] Profile: live search and ten-card scrolling list for All Businesses.
- [x] Tests, build, desktop and mobile preview checks; report unresolved listings.
- [ ] Real camera broadcast watched from a second device (needs a live auction and user devices).
- [ ] After publish: require the hosting mode in media-token (remove the older-app fallback).

# Imported listing correction (2026-12-27)
- [x] Compare all 332 imported parts/insurance listings to current company locations and filings; save old values and correction report.
- [x] Apply sourced address and coordinate corrections; no record deletions or frontend publication.
- [x] Verify map tiles, category counts, search and represented pins in desktop/mobile preview; run regression tests.
- [ ] Direct NAPA branch-page recheck: 43 pages were unavailable; locations came from recent official-location datasets.
