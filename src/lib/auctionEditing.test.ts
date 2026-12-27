import { describe, expect, it } from 'vitest';
import { canEditAuction, validateAuctionTerms, type EditableAuction } from './auctionEditing';
const now = Date.parse('2026-12-26T12:00:00Z');
const auction: EditableAuction = { id: 'a', creatorId: 'dealer', status: 'upcoming', startTime: '2026-12-27T12:00:00Z', endTime: '2026-12-28T12:00:00Z', bids: 0, startingPrice: 100, bidStatsKnown: true, hostSuspended: false };
describe('dealer auction editing', () => {
  it('allows explicitly approved brokers under the same owner-only editing window', () => {
    expect(canEditAuction(auction, 'dealer', 'broker', now, true)).toBe(true);
    expect(canEditAuction(auction, 'dealer', 'broker', now, false)).toBe(false);
    expect(canEditAuction(auction, 'other', 'broker', now, true)).toBe(false);
    expect(canEditAuction({...auction,bids:1}, 'dealer', 'broker', now, true)).toBe(false);
  });
  it('allows an approved dealer to edit own upcoming auction without bids', () => expect(canEditAuction(auction, 'dealer', 'dealer', now)).toBe(true));
  it('refuses revoked access', () => expect(canEditAuction(auction, 'dealer', 'customer', now)).toBe(false));
  it('refuses suspended access', () => expect(canEditAuction({ ...auction, hostSuspended: true }, 'dealer', 'dealer', now)).toBe(false));
  it('refuses unrelated dealers', () => expect(canEditAuction(auction, 'other', 'dealer', now)).toBe(false));
  it('refuses when there is a bid', () => expect(canEditAuction({ ...auction, bids: 1 }, 'dealer', 'dealer', now)).toBe(false));
  it('refuses unknown bid counts', () => expect(canEditAuction({ ...auction, bidStatsKnown: false }, 'dealer', 'dealer', now)).toBe(false));
  it('refuses live auctions', () => expect(canEditAuction({ ...auction, status: 'live' }, 'dealer', 'dealer', now)).toBe(false));
  it('refuses at the start even if status is upcoming', () => expect(canEditAuction(auction, 'dealer', 'dealer', Date.parse(auction.startTime))).toBe(false));
  it('refuses ended auctions', () => expect(canEditAuction({ ...auction, status: 'ended' }, 'dealer', 'dealer', now)).toBe(false));
  it('retains admin oversight', () => expect(canEditAuction({ ...auction, status: 'ended', bids: 1 }, 'admin', 'admin', now)).toBe(true));
  it('refuses signed-out editing', () => expect(canEditAuction(auction, null, null, now)).toBe(false));
  it('validates price and dates', () => expect(validateAuctionTerms('200.25', auction.startTime, auction.endTime, false, now)).toBeNull());
  it('refuses negative prices', () => expect(validateAuctionTerms('-1', auction.startTime, auction.endTime, false, now)).not.toBeNull());
  it('refuses non-finite prices', () => expect(validateAuctionTerms('NaN', auction.startTime, auction.endTime, false, now)).not.toBeNull());
  it('refuses more than two decimal places', () => expect(validateAuctionTerms('1.001', auction.startTime, auction.endTime, false, now)).not.toBeNull());
  it('refuses past starts', () => expect(validateAuctionTerms('200', '2026-12-25T12:00:00Z', auction.endTime, false, now)).not.toBeNull());
  it('refuses an end before its start', () => expect(validateAuctionTerms('200', auction.endTime, auction.startTime, false, now)).not.toBeNull());
});
