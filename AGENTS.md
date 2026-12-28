# Architecture
- Use one next-themes provider around the entire app, including toasters, with class-based light tokens and the existing dark default; shared switches retain compact pill geometry inside 44px touch labels.
- LiveKit handles auction and audio-only voice media; Lovable Cloud Edge Functions sign room-scoped tokens and reconcile signed webhooks, while existing database bidding and messaging stay authoritative. This isolates media failures from auction business logic.
- Keep the persisted `webrtc` stream-mode value for camera auctions, but use LiveKit transport; do not reintroduce legacy peer signaling or hardcoded viewer capacity. This preserves existing records and the published app's schema compatibility.
- Store media credentials only in backend secrets; participant tokens remain in memory. This prevents frontend credential exposure.

- Dealer roles must be issued by trusted administration; broker hosting additionally requires administrator-only `user_roles.auction_host_approved`, never signup metadata. The same eligibility gates auction creation, frontend host entries and media reconciliation so self-selected brokers cannot publish.
- Payment webhooks must use a signed event or retrieve the event from Stripe and reconcile current provider state; redirects use configured origins. This prevents forged subscriptions and redirect poisoning.

- Dealer auction edits and bid placement must serialize on the same auction row, with wall-clock checks after locking; keep the authenticated client and invoker triggers so ownership/role policies remain authoritative. This prevents concurrent bidding from bypassing the pre-start, no-bids editing window.
- `profiles` uses column-level read grants and private fields are read through owner-only `my_profile()`; grant new columns explicitly. Row rules cannot hide a column from administrators.
- Auction child data (broadcasts, bid totals) takes its visibility from the `auctions` policy, never `USING (true)`. This keeps hidden auctions hidden in one place.
- Members have no personal phone number: the only phone numbers are `businesses.phone`, and a trigger discards writes to the retired `profiles.phone`. The owner treats every member's number as a business number.
- Breaking privilege changes that the published app still depends on live in `supabase/release/` until after publication. The migration folders apply immediately to the live site.
- Auction pages are watch-only; only `/manage-auctions` asks `media-token` for `mode: 'host'`. A request without a mode still hosts for the owner so the published app keeps working; require the mode after publication.
- Account deletion goes through `delete-account`: cancel billing first, erase data with the backend-only `erase_account`, then soft-delete the sign-in. This never leaves a deleted member paying and keeps bid history intact; new tables holding member data must be added to `erase_account`.

- The app runs on TanStack Start: each page address is a file in `src/routes/` (shared frame in `_app.tsx`, sign-in guards on the route file), and existing navigation goes through `src/lib/router-compat.tsx`. Pages are prepared on the server first, so browser-only libraries (maps, media) load on the client, as `ClientServiceMap` does.
- Services called only by the app are server functions in `src/lib/*.functions.ts`, with server-only helpers in `*.server.ts` and the member's session attached by `src/lib/auth-attacher.ts`. Webhooks, the existing scheduled jobs and the functions another rule here names stay Edge Functions, because their addresses or guarantees are fixed.
- New recurring work is an App Workflow in `src/lib/workflows` (the security scan); the existing media-cleanup and email-queue jobs stay as they are. Schedules then live in code and are visible to the owner.
- The phone app is the Expo app in `expo/`, sharing this backend; it reads and writes data only through routes under `src/routes/api/public/` via its generated client. Installed builds keep calling those routes, so their shapes stay compatible.
