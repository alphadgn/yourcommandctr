export type AuctionStatus = "live" | "upcoming" | "ended";

/** What an auction is right now. The clock wins over a status that was never closed. */
export function auctionStatusAt(
  auction: { status: string; startTime: string; endTime: string },
  now: number,
): AuctionStatus {
  if (["ended", "cancelled", "canceled"].includes(auction.status)) return "ended";
  const start = Date.parse(auction.startTime);
  const end = Date.parse(auction.endTime);
  if (Number.isFinite(end) && now >= end) return "ended";
  if (auction.status === "live" || (Number.isFinite(start) && now >= start)) return "live";
  return "upcoming";
}
