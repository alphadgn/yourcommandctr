import { describe, expect, it, vi } from "vitest";
import type { RealtimeChannel } from "@supabase/supabase-js";
import {
  AUCTION_REALTIME_TOPIC,
  subscribeToAuctionRealtime,
  type AuctionRealtimeClient,
} from "./useAuctionRealtime";

const createRealtimeHarness = () => {
  let statusCallback: ((status: string) => void) | undefined;
  const on = vi.fn();
  const subscribe = vi.fn((callback: (status: string) => void) => {
    statusCallback = callback;
    return channel;
  });
  const channel = { on, subscribe } as unknown as RealtimeChannel;
  on.mockReturnValue(channel);

  const client: AuctionRealtimeClient = {
    channel: vi.fn(() => channel),
    removeChannel: vi.fn(async () => "ok"),
  };

  return {
    channel,
    client,
    on,
    getStatusCallback: () => statusCallback,
  };
};

describe("subscribeToAuctionRealtime", () => {
  it("registers auction and bid database events before subscribing", () => {
    const harness = createRealtimeHarness();
    const onAuctionChange = vi.fn();
    const onBidTotalsChange = vi.fn();

    subscribeToAuctionRealtime(harness.client, {
      onAuctionChange,
      onBidTotalsChange,
    });

    expect(harness.client.channel).toHaveBeenCalledWith(AUCTION_REALTIME_TOPIC);
    expect(harness.on).toHaveBeenNthCalledWith(
      1,
      "postgres_changes",
      { event: "*", schema: "public", table: "auctions" },
      onAuctionChange,
    );
    expect(harness.on).toHaveBeenNthCalledWith(
      2,
      "postgres_changes",
      { event: "*", schema: "public", table: "auction_bid_totals" },
      onBidTotalsChange,
    );

    const auctionPayload = { eventType: "UPDATE" };
    const bidPayload = { eventType: "INSERT" };
    const registeredAuctionHandler = harness.on.mock.calls[0]![2] as (
      payload: unknown,
    ) => void;
    const registeredBidHandler = harness.on.mock.calls[1]![2] as (
      payload: unknown,
    ) => void;

    registeredAuctionHandler(auctionPayload);
    registeredBidHandler(bidPayload);

    expect(onAuctionChange).toHaveBeenCalledWith(auctionPayload);
    expect(onBidTotalsChange).toHaveBeenCalledWith(bidPayload);
  });

  it("reports connection and reconnect states from the websocket channel", () => {
    const harness = createRealtimeHarness();
    const onStatusChange = vi.fn();

    subscribeToAuctionRealtime(harness.client, {
      onAuctionChange: vi.fn(),
      onBidTotalsChange: vi.fn(),
      onStatusChange,
    });

    const reportStatus = harness.getStatusCallback();
    expect(reportStatus).toBeTypeOf("function");

    reportStatus?.("SUBSCRIBED");
    reportStatus?.("CHANNEL_ERROR");
    reportStatus?.("TIMED_OUT");
    reportStatus?.("CLOSED");

    expect(onStatusChange.mock.calls.map(([status]) => status)).toEqual([
      "connected",
      "reconnecting",
      "reconnecting",
      "disconnected",
    ]);
  });

  it("removes its channel during cleanup", async () => {
    const harness = createRealtimeHarness();

    const cleanup = subscribeToAuctionRealtime(harness.client, {
      onAuctionChange: vi.fn(),
      onBidTotalsChange: vi.fn(),
    });
    cleanup();
    await Promise.resolve();

    expect(harness.client.removeChannel).toHaveBeenCalledWith(harness.channel);
  });
});
