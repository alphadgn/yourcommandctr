export const VOICE_CHANNELS = ['general', 'auctions', 'deals', 'help', 'off-topic'] as const;
export const isApprovedHost = (roles: readonly { role: string; auction_host_approved?: boolean }[] | null | undefined) => Boolean(roles?.some(r => r.role === 'dealer' || (r.role === 'broker' && r.auction_host_approved === true)));
export type AuctionMediaRow = { id: string; creator_id: string; status: string; start_time: string; end_time: string; stream_mode?: string | null; stream_url?: string | null; host_suspended?: boolean | null };
export type MediaMode = 'viewer' | 'host';
export function auctionMediaAccess(auction: AuctionMediaRow, userId: string, now = Date.now(), mode?: MediaMode) {
  if (auction.host_suspended) throw new Error('Auction is not available');
  if (['ended', 'cancelled', 'canceled'].includes(auction.status) || !Number.isFinite(Date.parse(auction.end_time)) || Date.parse(auction.end_time) <= now) throw new Error('Auction has ended or been cancelled');
  if (!Number.isFinite(Date.parse(auction.start_time)) || Date.parse(auction.start_time) > now) throw new Error('Auction has not started');
  if ((auction.stream_mode ?? (auction.stream_url ? 'external' : 'webrtc')) !== 'webrtc') throw new Error('Auction does not use a camera broadcast');
  const owner = auction.creator_id === userId;
  if (mode === 'host' && !owner) throw new Error('Only the auction owner can host this broadcast');
  // No mode: the previously published app, where an owner only asks after pressing Go Live.
  return { room: `auction-${auction.id}`, host: owner && mode !== 'viewer', ttl: Math.max(1, Math.min(120, Math.floor((Date.parse(auction.end_time) - now) / 1000))) };
}
export function mediaGrant(room: string, kind: 'host' | 'viewer' | 'voice') {
  return { roomJoin: true, room, canSubscribe: true, canPublish: kind !== 'viewer', canPublishData: false, canUpdateOwnMetadata: false, roomAdmin: false, roomCreate: false, ...(kind === 'host' ? { canPublishSources: ['camera', 'microphone'] } : kind === 'voice' ? { canPublishSources: ['microphone'] } : {}) };
}
