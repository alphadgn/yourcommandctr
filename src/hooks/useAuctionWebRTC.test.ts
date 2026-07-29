import { describe, expect, it } from "vitest";
import {
  FALLBACK_WEBRTC_ICE_SERVERS,
  getAuctionViewerPeerTopic,
  getAuctionWebRTCTopics,
  isAuctionWebRTCSignal,
  MAX_AUCTION_STREAM_VIEWERS,
  parseAuctionIceServers,
} from "./useAuctionWebRTC";

const auctionId = "2fab63df-5f90-41cc-a85d-8347af3ceef0";
const viewerUserId = "0fdcd8fd-35f0-48be-9fb0-d98d87364ee5";
const viewerPeerId = "d2ca2dbc-9154-4fb2-96ae-ddab63e81a85";

describe("auction WebRTC topics", () => {
  it("uses the RLS-compatible host, request, and per-viewer topics", () => {
    expect(getAuctionWebRTCTopics(auctionId)).toEqual({
      host: `auction:${auctionId}:host`,
      requests: `auction:${auctionId}:requests`,
    });
    expect(
      getAuctionViewerPeerTopic(auctionId, viewerUserId, viewerPeerId),
    ).toBe(
      `auction:${auctionId}:peer:${viewerUserId}:${viewerPeerId}`,
    );
  });
});

describe("parseAuctionIceServers", () => {
  it("accepts valid STUN and TURN configuration", () => {
    expect(
      parseAuctionIceServers(
        JSON.stringify([
          { urls: "stun:stun.example.com:3478" },
          {
            urls: [
              "turn:turn.example.com:3478?transport=udp",
              "turns:turn.example.com:443?transport=tcp",
            ],
            username: "temporary-user",
            credential: "temporary-password",
          },
        ]),
      ),
    ).toEqual([
      { urls: "stun:stun.example.com:3478" },
      {
        urls: [
          "turn:turn.example.com:3478?transport=udp",
          "turns:turn.example.com:443?transport=tcp",
        ],
        username: "temporary-user",
        credential: "temporary-password",
      },
    ]);
  });

  it("falls back when configuration is absent or malformed", () => {
    expect(parseAuctionIceServers(undefined)).toEqual(
      FALLBACK_WEBRTC_ICE_SERVERS,
    );
    expect(parseAuctionIceServers("{not-json")).toEqual(
      FALLBACK_WEBRTC_ICE_SERVERS,
    );
    expect(
      parseAuctionIceServers(
        JSON.stringify([{ urls: "https://not-an-ice-server.test" }]),
      ),
    ).toEqual(FALLBACK_WEBRTC_ICE_SERVERS);
  });
});

describe("isAuctionWebRTCSignal", () => {
  it("accepts a scoped viewer request", () => {
    expect(
      isAuctionWebRTCSignal(
        {
          v: 1,
          auctionId,
          kind: "viewer-request",
          from: viewerPeerId,
          requestId: "request-1",
          sentAt: Date.now(),
          viewerPeerId,
          viewerUserId,
        },
        auctionId,
      ),
    ).toBe(true);
  });

  it("accepts SDP and ICE signals with bounded payloads", () => {
    expect(
      isAuctionWebRTCSignal({
        v: 1,
        auctionId,
        kind: "offer",
        from: "host-peer",
        negotiationId: "negotiation-1",
        sdp: { type: "offer", sdp: "v=0\r\n" },
        sentAt: Date.now(),
        sessionId: "host-session",
        to: viewerPeerId,
      }),
    ).toBe(true);

    expect(
      isAuctionWebRTCSignal({
        v: 1,
        auctionId,
        candidate: {
          candidate: "candidate:1 1 UDP 1 192.0.2.1 10000 typ host",
        },
        kind: "viewer-ice",
        from: viewerPeerId,
        negotiationId: "negotiation-1",
        sentAt: Date.now(),
        sessionId: "host-session",
        to: "host-peer",
      }),
    ).toBe(true);
  });

  it("rejects cross-auction, malformed, and oversized signals", () => {
    expect(
      isAuctionWebRTCSignal(
        {
          v: 1,
          auctionId: "another-auction",
          kind: "viewer-request",
          from: viewerPeerId,
          requestId: "request-1",
          sentAt: Date.now(),
          viewerPeerId,
          viewerUserId,
        },
        auctionId,
      ),
    ).toBe(false);

    expect(
      isAuctionWebRTCSignal({
        v: 1,
        auctionId,
        kind: "host-heartbeat",
        from: "host-peer",
        hostPeerId: "host-peer",
        sentAt: Date.now(),
        sessionId: "host-session",
        viewerCount: MAX_AUCTION_STREAM_VIEWERS + 1,
      }),
    ).toBe(false);

    expect(
      isAuctionWebRTCSignal({
        v: 1,
        auctionId,
        kind: "offer",
        from: "host-peer",
        negotiationId: "negotiation-1",
        sdp: { type: "offer", sdp: "x".repeat(100_001) },
        sentAt: Date.now(),
        sessionId: "host-session",
        to: viewerPeerId,
      }),
    ).toBe(false);
  });
});
