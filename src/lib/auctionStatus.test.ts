import { describe, expect, it } from "vitest";
import { auctionStatusAt } from "./auctionStatus";

const now = Date.parse("2026-12-28T12:00:00Z");
const at = (status: string, startTime: string, endTime: string) => auctionStatusAt({ status, startTime, endTime }, now);

describe("live auctions", () => {
  it("counts an auction that has started and not ended", () => {
    expect(at("upcoming", "2026-12-28T11:00:00Z", "2026-12-28T13:00:00Z")).toBe("live");
  });
  it("does not count one still marked live after its end time", () => {
    expect(at("live", "2026-12-26T23:28:00Z", "2026-12-26T23:36:00Z")).toBe("ended");
  });
  it("does not count a scheduled or cancelled auction", () => {
    expect(at("upcoming", "2026-12-29T11:00:00Z", "2026-12-29T13:00:00Z")).toBe("upcoming");
    expect(at("cancelled", "2026-12-28T11:00:00Z", "2026-12-28T13:00:00Z")).toBe("ended");
  });
});
