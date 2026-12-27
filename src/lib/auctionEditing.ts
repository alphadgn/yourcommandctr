export type EditableAuction = {
  id: string; creatorId: string; status: string; startTime: string; endTime: string;
  startingPrice: number; bids: number; bidStatsKnown: boolean; hostSuspended: boolean;
};

export function canEditAuction(auction: EditableAuction, userId: string | null, role: string | null, now = Date.now(), hostApproved = false) {
  if (!userId) return false;
  if (role === 'admin') return true;
  return (role === 'dealer' || (role === 'broker' && hostApproved)) && auction.creatorId === userId && !auction.hostSuspended &&
    auction.status === 'upcoming' && Date.parse(auction.startTime) > now &&
    auction.bidStatsKnown && auction.bids === 0;
}

export function validateAuctionTerms(price: string, start: string, end: string, isAdmin: boolean, now = Date.now()) {
  const amount = Number(price);
  if (!price.trim() || !Number.isFinite(amount) || amount < 0 || amount > 9999999999.99 || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.0001) {
    return 'Enter a valid starting price with at most two decimal places';
  }
  const starts = Date.parse(start), ends = Date.parse(end);
  if (!Number.isFinite(starts) || !Number.isFinite(ends)) return 'Choose valid start and end times';
  if (!isAdmin && starts <= now) return 'The new start time must be in the future';
  if (ends <= starts) return 'The end time must be after the start time';
  return null;
}

export function localDateTime(iso: string) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
