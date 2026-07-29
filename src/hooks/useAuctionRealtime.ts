import { useEffect, useState } from "react";
import type {
  RealtimeChannel,
  RealtimePostgresChangesPayload,
} from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type AuctionRealtimeStatus =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected";

type AuctionPayload = RealtimePostgresChangesPayload<Tables<"auctions">>;
type BidTotalsPayload = RealtimePostgresChangesPayload<
  Tables<"auction_bid_totals">
>;

type AuctionRealtimeHandlers = {
  onAuctionChange: (payload: AuctionPayload) => void;
  onBidTotalsChange: (payload: BidTotalsPayload) => void;
  onStatusChange?: (status: AuctionRealtimeStatus) => void;
};

export type AuctionRealtimeClient = {
  channel: (topic: string) => RealtimeChannel;
  removeChannel: (channel: RealtimeChannel) => Promise<unknown>;
};

export const AUCTION_REALTIME_TOPIC = "auction-floor";

const toConnectionStatus = (status: string): AuctionRealtimeStatus => {
  if (status === "SUBSCRIBED") return "connected";
  if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
    return "reconnecting";
  }
  return "disconnected";
};

/**
 * Creates the one shared auction-floor channel. Supabase handles socket rejoin;
 * the status callback exposes reconnects so the UI never silently appears live.
 */
export const subscribeToAuctionRealtime = (
  client: AuctionRealtimeClient,
  handlers: AuctionRealtimeHandlers,
) => {
  const channel = client
    .channel(AUCTION_REALTIME_TOPIC)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "auctions" },
      handlers.onAuctionChange,
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "auction_bid_totals" },
      handlers.onBidTotalsChange,
    );

  channel.subscribe((status) => {
    handlers.onStatusChange?.(toConnectionStatus(status));
  });

  return () => {
    void client.removeChannel(channel);
  };
};

export const useAuctionRealtime = ({
  onAuctionChange,
  onBidTotalsChange,
  onConnected,
}: AuctionRealtimeHandlers & { onConnected?: () => void }) => {
  const [status, setStatus] =
    useState<AuctionRealtimeStatus>("connecting");

  useEffect(() => {
    setStatus("connecting");
    let active = true;

    const unsubscribe = subscribeToAuctionRealtime(supabase, {
      onAuctionChange,
      onBidTotalsChange,
      onStatusChange: (nextStatus) => {
        if (!active) return;
        setStatus(nextStatus);
        if (nextStatus === "connected") onConnected?.();
      },
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [onAuctionChange, onBidTotalsChange, onConnected]);

  return status;
};
