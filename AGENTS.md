# Architecture
- LiveKit handles auction and audio-only voice media; Lovable Cloud Edge Functions sign room-scoped tokens and reconcile signed webhooks, while existing database bidding and messaging stay authoritative. This isolates media failures from auction business logic.
- Keep the persisted `webrtc` stream-mode value for camera auctions, but use LiveKit transport; do not reintroduce legacy peer signaling or hardcoded viewer capacity. This preserves existing records and the published app's schema compatibility.
- Store media credentials only in backend secrets; participant tokens remain in memory. This prevents frontend credential exposure.
