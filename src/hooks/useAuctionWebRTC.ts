import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export const MAX_AUCTION_STREAM_VIEWERS = 8;
export const HOST_HEARTBEAT_INTERVAL_MS = 5_000;
export const HOST_HEARTBEAT_TIMEOUT_MS = 15_000;
export const HOST_PEER_CONNECT_TIMEOUT_MS = 20_000;
export const VIEWER_REQUEST_RETRY_MS = 4_000;

export const DEFAULT_AUCTION_MEDIA_CONSTRAINTS: MediaStreamConstraints = {
  audio: {
    autoGainControl: true,
    echoCancellation: true,
    noiseSuppression: true,
  },
  video: {
    facingMode: "environment",
    frameRate: { ideal: 24, max: 30 },
    height: { ideal: 720 },
    width: { ideal: 1280 },
  },
};

export const FALLBACK_WEBRTC_ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

export type AuctionWebRTCStatus =
  | "idle"
  | "sign-in-required"
  | "requesting-permission"
  | "starting"
  | "waiting-for-host"
  | "connecting"
  | "reconnecting"
  | "live"
  | "full"
  | "stopped"
  | "error";

type SignalBase = {
  v: 1;
  auctionId: string;
  from: string;
  sentAt: number;
};

export type ViewerRequestSignal = SignalBase & {
  kind: "viewer-request";
  requestId: string;
  viewerPeerId: string;
  viewerUserId: string;
};

export type HostHeartbeatSignal = SignalBase & {
  kind: "host-heartbeat";
  hostPeerId: string;
  sessionId: string;
  viewerCount: number;
};

export type HostStoppedSignal = SignalBase & {
  kind: "host-stopped";
  hostPeerId: string;
  sessionId: string;
};

export type StreamFullSignal = SignalBase & {
  kind: "stream-full";
  sessionId: string;
  to: string;
  viewerUserId: string;
};

export type OfferSignal = SignalBase & {
  kind: "offer";
  negotiationId: string;
  sdp: RTCSessionDescriptionInit;
  sessionId: string;
  to: string;
};

export type AnswerSignal = SignalBase & {
  kind: "answer";
  negotiationId: string;
  sdp: RTCSessionDescriptionInit;
  sessionId: string;
  to: string;
};

export type IceCandidateSignal = SignalBase & {
  candidate: RTCIceCandidateInit;
  kind: "host-ice" | "viewer-ice";
  negotiationId: string;
  sessionId: string;
  to: string;
};

export type ViewerLeftSignal = SignalBase & {
  kind: "viewer-left";
  negotiationId?: string;
  sessionId?: string;
  to?: string;
};

export type AuctionWebRTCSignal =
  | ViewerRequestSignal
  | HostHeartbeatSignal
  | HostStoppedSignal
  | StreamFullSignal
  | OfferSignal
  | AnswerSignal
  | IceCandidateSignal
  | ViewerLeftSignal;

export type AuctionWebRTCTopics = {
  host: string;
  requests: string;
};

export const getAuctionWebRTCTopics = (
  auctionId: string,
): AuctionWebRTCTopics => ({
  host: `auction:${auctionId}:host`,
  requests: `auction:${auctionId}:requests`,
});

export const getAuctionViewerPeerTopic = (
  auctionId: string,
  viewerUserId: string,
  tabSessionId: string,
) => `auction:${auctionId}:peer:${viewerUserId}:${tabSessionId}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isString = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0;

const SAFE_SIGNAL_ID = /^[A-Za-z0-9_-]{1,128}$/;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const isSafeSignalId = (value: unknown): value is string =>
  typeof value === "string" && SAFE_SIGNAL_ID.test(value);

const isUuid = (value: unknown): value is string =>
  typeof value === "string" && UUID.test(value);

const isSessionDescription = (
  value: unknown,
  expectedType: "offer" | "answer",
): value is RTCSessionDescriptionInit =>
  isRecord(value) &&
  value.type === expectedType &&
  typeof value.sdp === "string" &&
  value.sdp.length <= 100_000;

const isIceCandidate = (value: unknown): value is RTCIceCandidateInit =>
  isRecord(value) &&
  typeof value.candidate === "string" &&
  value.candidate.length <= 8_192;

/**
 * Signaling arrives from another browser and must be treated as untrusted input.
 * Topic RLS controls membership; this guard protects the WebRTC/browser APIs.
 */
export const isAuctionWebRTCSignal = (
  value: unknown,
  expectedAuctionId?: string,
): value is AuctionWebRTCSignal => {
  if (
    !isRecord(value) ||
    value.v !== 1 ||
    !isUuid(value.auctionId) ||
    (expectedAuctionId !== undefined &&
      value.auctionId !== expectedAuctionId) ||
    !isSafeSignalId(value.from) ||
    typeof value.sentAt !== "number" ||
    !Number.isFinite(value.sentAt) ||
    !isString(value.kind)
  ) {
    return false;
  }

  switch (value.kind) {
    case "viewer-request":
      return (
        isSafeSignalId(value.requestId) &&
        isSafeSignalId(value.viewerPeerId) &&
        value.from === value.viewerPeerId &&
        isUuid(value.viewerUserId)
      );
    case "host-heartbeat":
      return (
        isSafeSignalId(value.hostPeerId) &&
        value.from === value.hostPeerId &&
        isSafeSignalId(value.sessionId) &&
        typeof value.viewerCount === "number" &&
        Number.isInteger(value.viewerCount) &&
        value.viewerCount >= 0 &&
        value.viewerCount <= MAX_AUCTION_STREAM_VIEWERS
      );
    case "host-stopped":
      return (
        isSafeSignalId(value.hostPeerId) &&
        value.from === value.hostPeerId &&
        isSafeSignalId(value.sessionId)
      );
    case "stream-full":
      return (
        isSafeSignalId(value.sessionId) &&
        isSafeSignalId(value.to) &&
        isUuid(value.viewerUserId)
      );
    case "offer":
      return (
        isSafeSignalId(value.negotiationId) &&
        isSafeSignalId(value.sessionId) &&
        isSafeSignalId(value.to) &&
        isSessionDescription(value.sdp, "offer")
      );
    case "answer":
      return (
        isSafeSignalId(value.negotiationId) &&
        isSafeSignalId(value.sessionId) &&
        isSafeSignalId(value.to) &&
        isSessionDescription(value.sdp, "answer")
      );
    case "host-ice":
    case "viewer-ice":
      return (
        isSafeSignalId(value.negotiationId) &&
        isSafeSignalId(value.sessionId) &&
        isSafeSignalId(value.to) &&
        isIceCandidate(value.candidate)
      );
    case "viewer-left":
      return (
        (value.negotiationId === undefined ||
          isSafeSignalId(value.negotiationId)) &&
        (value.sessionId === undefined ||
          isSafeSignalId(value.sessionId)) &&
        (value.to === undefined || isSafeSignalId(value.to))
      );
    default:
      return false;
  }
};

const isIceUrl = (value: unknown): value is string =>
  typeof value === "string" &&
  /^(stun|stuns|turn|turns):/i.test(value.trim());

const normalizeIceServer = (value: unknown): RTCIceServer | null => {
  if (!isRecord(value)) return null;

  const urls = Array.isArray(value.urls)
    ? value.urls.filter(isIceUrl)
    : isIceUrl(value.urls)
      ? value.urls
      : [];
  if (!urls.length) return null;

  const server: RTCIceServer = { urls };
  if (typeof value.username === "string") {
    server.username = value.username;
  }
  if (typeof value.credential === "string") {
    server.credential = value.credential;
  }
  return server;
};

/**
 * VITE_WEBRTC_ICE_SERVERS is a JSON array of RTCIceServer objects. This is
 * suitable for STUN and short-lived TURN credentials. Long-lived TURN secrets
 * must not be shipped in a Vite environment variable.
 */
export const parseAuctionIceServers = (
  rawValue: string | undefined,
): RTCIceServer[] => {
  if (!rawValue?.trim()) return [...FALLBACK_WEBRTC_ICE_SERVERS];

  try {
    const parsed: unknown = JSON.parse(rawValue);
    if (!Array.isArray(parsed)) return [...FALLBACK_WEBRTC_ICE_SERVERS];

    const servers = parsed
      .map(normalizeIceServer)
      .filter((server): server is RTCIceServer => server !== null);
    return servers.length ? servers : [...FALLBACK_WEBRTC_ICE_SERVERS];
  } catch {
    return [...FALLBACK_WEBRTC_ICE_SERVERS];
  }
};

const extractSignal = (
  message: unknown,
  auctionId: string,
): AuctionWebRTCSignal | null => {
  if (!isRecord(message)) return null;
  const signal = message.payload;
  return isAuctionWebRTCSignal(signal, auctionId) ? signal : null;
};

const createId = () => {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }

  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
};

const privateChannel = (topic: string) =>
  supabase.channel(topic, {
    config: {
      private: true,
      broadcast: { ack: true, self: false },
    },
  });

const sendSignal = async (
  channel: RealtimeChannel,
  signal: AuctionWebRTCSignal,
) => {
  try {
    return (
      (await channel.send({
        type: "broadcast",
        event: "auction-webrtc",
        payload: signal,
      })) === "ok"
    );
  } catch {
    return false;
  }
};

const stopMediaStream = (stream: MediaStream | null) => {
  stream?.getTracks().forEach((track) => track.stop());
};

const mediaErrorMessage = (error: unknown) => {
  if (error instanceof DOMException) {
    if (
      error.name === "NotAllowedError" ||
      error.name === "SecurityError"
    ) {
      return "Camera and microphone permission was denied.";
    }
    if (error.name === "NotFoundError") {
      return "No camera or microphone was found.";
    }
    if (error.name === "NotReadableError") {
      return "The camera or microphone is already in use.";
    }
    if (error.name === "OverconstrainedError") {
      return "The selected camera cannot satisfy the requested video settings.";
    }
  }
  return error instanceof Error
    ? error.message
    : "Could not start the camera and microphone.";
};

type HostPeer = {
  channel: RealtimeChannel;
  channelReady: boolean;
  connectionTimer: number | null;
  creatingOffer: boolean;
  disconnectTimer: number | null;
  lastOffer: RTCSessionDescriptionInit | null;
  negotiationId: string;
  pc: RTCPeerConnection | null;
  pendingCandidates: RTCIceCandidateInit[];
  requestId: string;
  viewerPeerId: string;
  viewerUserId: string;
};

type HostControl = {
  announcementChannel: RealtimeChannel;
  announcementReady: boolean;
  heartbeatTimer: number | null;
  hostPeerId: string;
  requestsChannel: RealtimeChannel;
  requestsReady: boolean;
  sessionId: string;
};

type ViewerControl = {
  currentHostPeerId: string | null;
  currentNegotiationId: string | null;
  currentSessionId: string | null;
  fullRetryTimer: number | null;
  heartbeatTimer: number | null;
  handlingOffer: boolean;
  hostChannel: RealtimeChannel;
  hostReady: boolean;
  isFull: boolean;
  lastAnswer: RTCSessionDescriptionInit | null;
  lastHeartbeatAt: number;
  peerChannel: RealtimeChannel;
  peerReady: boolean;
  pendingCandidates: Map<string, RTCIceCandidateInit[]>;
  requestId: string;
  requestRetryTimer: number | null;
  requestsChannel: RealtimeChannel;
  requestsReady: boolean;
  viewerPeerId: string;
};

export type UseAuctionWebRTCOptions = {
  auctionId: string | null;
  currentUserId: string | null;
  enabled: boolean;
  hostUserId: string | null;
  iceServers?: RTCIceServer[];
  isHost: boolean;
  mediaConstraints?: MediaStreamConstraints;
};

export type UseAuctionWebRTCResult = {
  error: string | null;
  isStreaming: boolean;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  startStreaming: () => Promise<boolean>;
  status: AuctionWebRTCStatus;
  stopStreaming: () => Promise<void>;
  viewerCount: number;
};

export const useAuctionWebRTC = ({
  auctionId,
  currentUserId,
  enabled,
  hostUserId,
  iceServers,
  isHost,
  mediaConstraints = DEFAULT_AUCTION_MEDIA_CONSTRAINTS,
}: UseAuctionWebRTCOptions): UseAuctionWebRTCResult => {
  const [status, setStatus] = useState<AuctionWebRTCStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [viewerCount, setViewerCount] = useState(0);
  const [isStreaming, setIsStreaming] = useState(false);

  const lifecycleRef = useRef(0);
  const hostAttemptRef = useRef(0);
  const hostControlRef = useRef<HostControl | null>(null);
  const hostPeersRef = useRef(new Map<string, HostPeer>());
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const viewerControlRef = useRef<ViewerControl | null>(null);
  const viewerPcRef = useRef<RTCPeerConnection | null>(null);

  const resolvedIceServers = useMemo(
    () =>
      iceServers?.length
        ? iceServers
        : parseAuctionIceServers(
            import.meta.env.VITE_WEBRTC_ICE_SERVERS as string | undefined,
          ),
    [iceServers],
  );

  const disposeHostPeer = useCallback((peer: HostPeer) => {
    if (peer.connectionTimer !== null) {
      window.clearTimeout(peer.connectionTimer);
    }
    if (peer.disconnectTimer !== null) {
      window.clearTimeout(peer.disconnectTimer);
    }
    peer.pc?.close();
    peer.pc = null;
    void supabase.removeChannel(peer.channel);
  }, []);

  const cleanupHost = useCallback(
    (stopTracks: boolean, updateState: boolean) => {
      hostAttemptRef.current += 1;

      const control = hostControlRef.current;
      hostControlRef.current = null;
      if (control) {
        if (control.heartbeatTimer !== null) {
          window.clearInterval(control.heartbeatTimer);
        }
        void supabase.removeChannel(control.announcementChannel);
        void supabase.removeChannel(control.requestsChannel);
      }

      hostPeersRef.current.forEach(disposeHostPeer);
      hostPeersRef.current.clear();

      if (stopTracks) {
        stopMediaStream(localStreamRef.current);
      }
      localStreamRef.current = null;

      if (updateState) {
        setLocalStream(null);
        setViewerCount(0);
        setIsStreaming(false);
      }
    },
    [disposeHostPeer],
  );

  const closeViewerPeer = useCallback((updateState: boolean) => {
    viewerPcRef.current?.close();
    viewerPcRef.current = null;
    stopMediaStream(remoteStreamRef.current);
    remoteStreamRef.current = null;
    if (updateState) setRemoteStream(null);
  }, []);

  const cleanupViewer = useCallback(
    (updateState: boolean) => {
      const control = viewerControlRef.current;
      viewerControlRef.current = null;

      if (control) {
        if (control.requestRetryTimer !== null) {
          window.clearInterval(control.requestRetryTimer);
        }
        if (control.heartbeatTimer !== null) {
          window.clearInterval(control.heartbeatTimer);
        }
        if (control.fullRetryTimer !== null) {
          window.clearTimeout(control.fullRetryTimer);
        }

        const leftSignal: ViewerLeftSignal = {
          v: 1,
          auctionId: auctionId ?? "",
          kind: "viewer-left",
          from: control.viewerPeerId,
          sentAt: Date.now(),
          negotiationId: control.currentNegotiationId ?? undefined,
          sessionId: control.currentSessionId ?? undefined,
          to: control.currentHostPeerId ?? undefined,
        };
        if (auctionId && control.peerReady) {
          void sendSignal(control.peerChannel, leftSignal);
        }

        void supabase.removeChannel(control.hostChannel);
        void supabase.removeChannel(control.requestsChannel);
        void supabase.removeChannel(control.peerChannel);
      }

      closeViewerPeer(updateState);
    },
    [auctionId, closeViewerPeer],
  );

  const stopStreaming = useCallback(async () => {
    const control = hostControlRef.current;
    if (control && auctionId && control.announcementReady) {
      const stoppedSignal: HostStoppedSignal = {
        v: 1,
        auctionId,
        kind: "host-stopped",
        from: control.hostPeerId,
        hostPeerId: control.hostPeerId,
        sentAt: Date.now(),
        sessionId: control.sessionId,
      };
      await sendSignal(control.announcementChannel, stoppedSignal);
    }

    cleanupHost(true, true);
    setError(null);
    setStatus("stopped");
  }, [auctionId, cleanupHost]);

  const startStreaming = useCallback(async () => {
    if (
      !enabled ||
      !auctionId ||
      !currentUserId ||
      !hostUserId ||
      !isHost ||
      currentUserId !== hostUserId
    ) {
      setError("Only this auction's host can start its live camera.");
      setStatus(currentUserId ? "error" : "sign-in-required");
      return false;
    }

    if (
      typeof window !== "undefined" &&
      window.isSecureContext === false
    ) {
      setError("Camera streaming requires HTTPS or localhost.");
      setStatus("error");
      return false;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera streaming is not supported by this browser.");
      setStatus("error");
      return false;
    }

    cleanupHost(true, true);
    const attempt = ++hostAttemptRef.current;
    const lifecycle = lifecycleRef.current;
    setError(null);
    setStatus("requesting-permission");

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia(mediaConstraints);
    } catch (captureError) {
      if (
        attempt === hostAttemptRef.current &&
        lifecycle === lifecycleRef.current
      ) {
        setError(mediaErrorMessage(captureError));
        setStatus("error");
      }
      return false;
    }

    if (
      attempt !== hostAttemptRef.current ||
      lifecycle !== lifecycleRef.current
    ) {
      stopMediaStream(stream);
      return false;
    }

    localStreamRef.current = stream;
    setLocalStream(stream);
    setIsStreaming(true);
    setStatus("starting");

    try {
      await supabase.realtime.setAuth();
    } catch {
      stopMediaStream(stream);
      localStreamRef.current = null;
      setLocalStream(null);
      setIsStreaming(false);
      setError("Could not authenticate the private streaming channel.");
      setStatus("error");
      return false;
    }

    if (
      attempt !== hostAttemptRef.current ||
      lifecycle !== lifecycleRef.current
    ) {
      stopMediaStream(stream);
      return false;
    }

    const topics = getAuctionWebRTCTopics(auctionId);
    const hostPeerId = createId();
    const sessionId = createId();
    const announcementChannel = privateChannel(topics.host);
    const requestsChannel = privateChannel(topics.requests);
    const control: HostControl = {
      announcementChannel,
      announcementReady: false,
      heartbeatTimer: null,
      hostPeerId,
      requestsChannel,
      requestsReady: false,
      sessionId,
    };
    hostControlRef.current = control;

    const isCurrent = () =>
      lifecycle === lifecycleRef.current &&
      attempt === hostAttemptRef.current &&
      hostControlRef.current === control;

    const updateConnectedViewerCount = () => {
      if (!isCurrent()) return;
      const count = [...hostPeersRef.current.values()].filter(
        (peer) => peer.pc?.connectionState === "connected",
      ).length;
      setViewerCount(count);
    };

    const sendHeartbeat = async () => {
      if (!isCurrent() || !control.announcementReady) return;
      const heartbeat: HostHeartbeatSignal = {
        v: 1,
        auctionId,
        kind: "host-heartbeat",
        from: hostPeerId,
        hostPeerId,
        sentAt: Date.now(),
        sessionId,
        viewerCount: [...hostPeersRef.current.values()].filter(
          (peer) => peer.pc?.connectionState === "connected",
        ).length,
      };
      const sent = await sendSignal(announcementChannel, heartbeat);
      if (!sent && isCurrent()) setStatus("reconnecting");
    };

    const closePeer = (key: string, peer: HostPeer) => {
      if (hostPeersRef.current.get(key) !== peer) return;
      hostPeersRef.current.delete(key);
      disposeHostPeer(peer);
      updateConnectedViewerCount();
    };

    const sendToPeer = (
      peer: HostPeer,
      signal: AuctionWebRTCSignal,
    ) => {
      if (!isCurrent() || !peer.channelReady) {
        return Promise.resolve(false);
      }
      return sendSignal(peer.channel, signal);
    };

    const negotiate = async (peer: HostPeer, iceRestart = false) => {
      if (
        !isCurrent() ||
        !peer.channelReady ||
        peer.creatingOffer ||
        peer.pc?.signalingState === "closed"
      ) {
        return;
      }

      peer.creatingOffer = true;
      try {
        if (!peer.pc) {
          const pc = new RTCPeerConnection({
            iceServers: resolvedIceServers,
          });
          peer.pc = pc;
          stream.getTracks().forEach((track) => pc.addTrack(track, stream));

          pc.onicecandidate = (event) => {
            if (!event.candidate || !isCurrent()) return;
            const candidateSignal: IceCandidateSignal = {
              v: 1,
              auctionId,
              candidate: event.candidate.toJSON(),
              kind: "host-ice",
              from: hostPeerId,
              negotiationId: peer.negotiationId,
              sentAt: Date.now(),
              sessionId,
              to: peer.viewerPeerId,
            };
            void sendToPeer(peer, candidateSignal);
          };

          pc.onconnectionstatechange = () => {
            if (!isCurrent() || peer.pc !== pc) return;
            updateConnectedViewerCount();
            if (pc.connectionState === "connected") {
              if (peer.connectionTimer !== null) {
                window.clearTimeout(peer.connectionTimer);
                peer.connectionTimer = null;
              }
              if (peer.disconnectTimer !== null) {
                window.clearTimeout(peer.disconnectTimer);
                peer.disconnectTimer = null;
              }
              setStatus("live");
              return;
            }
            if (
              pc.connectionState === "disconnected" &&
              peer.disconnectTimer === null
            ) {
              peer.disconnectTimer = window.setTimeout(() => {
                peer.disconnectTimer = null;
                if (
                  isCurrent() &&
                  peer.pc === pc &&
                  (pc.connectionState === "disconnected" ||
                    pc.connectionState === "failed")
                ) {
                  void negotiate(peer, true);
                }
              }, 8_000);
              return;
            }
            if (pc.connectionState === "failed") {
              void negotiate(peer, true);
            }
          };
        }

        const pc = peer.pc;
        if (!pc) return;
        peer.negotiationId = createId();
        peer.pendingCandidates = [];
        peer.lastOffer = null;
        const offer = await pc.createOffer({ iceRestart });
        await pc.setLocalDescription(offer);
        if (!isCurrent() || peer.pc !== pc || !pc.localDescription) return;

        peer.lastOffer = {
          sdp: pc.localDescription.sdp,
          type: "offer",
        };
        const offerSignal: OfferSignal = {
          v: 1,
          auctionId,
          kind: "offer",
          from: hostPeerId,
          negotiationId: peer.negotiationId,
          sdp: peer.lastOffer,
          sentAt: Date.now(),
          sessionId,
          to: peer.viewerPeerId,
        };
        await sendToPeer(peer, offerSignal);
        if (peer.connectionTimer !== null) {
          window.clearTimeout(peer.connectionTimer);
        }
        peer.connectionTimer = window.setTimeout(() => {
          peer.connectionTimer = null;
          if (
            isCurrent() &&
            peer.pc === pc &&
            pc.connectionState !== "connected"
          ) {
            const key = `${peer.viewerUserId}:${peer.viewerPeerId}`;
            closePeer(key, peer);
          }
        }, HOST_PEER_CONNECT_TIMEOUT_MS);
      } catch {
        const key = `${peer.viewerUserId}:${peer.viewerPeerId}`;
        closePeer(key, peer);
      } finally {
        peer.creatingOffer = false;
      }
    };

    const handlePeerSignal = async (
      key: string,
      peer: HostPeer,
      message: unknown,
    ) => {
      const signal = extractSignal(message, auctionId);
      if (
        !signal ||
        !isCurrent() ||
        hostPeersRef.current.get(key) !== peer
      ) {
        return;
      }

      if (signal.kind === "viewer-left") {
        if (!signal.to || signal.to === hostPeerId) closePeer(key, peer);
        return;
      }
      if (signal.kind !== "answer" && signal.kind !== "viewer-ice") {
        return;
      }
      if (
        signal.to !== hostPeerId ||
        signal.sessionId !== sessionId ||
        signal.negotiationId !== peer.negotiationId ||
        signal.from !== peer.viewerPeerId ||
        !peer.pc
      ) {
        return;
      }

      try {
        if (signal.kind === "answer") {
          if (peer.pc.signalingState !== "have-local-offer") return;
          await peer.pc.setRemoteDescription(signal.sdp);
          const candidates = peer.pendingCandidates.splice(0);
          for (const candidate of candidates) {
            await peer.pc.addIceCandidate(candidate);
          }
        } else if (signal.kind === "viewer-ice") {
          if (
            peer.pc.remoteDescription &&
            peer.pc.signalingState !== "have-local-offer"
          ) {
            await peer.pc.addIceCandidate(signal.candidate);
          } else if (peer.pendingCandidates.length < 128) {
            peer.pendingCandidates.push(signal.candidate);
          }
        }
      } catch {
        closePeer(key, peer);
      }
    };

    const acceptViewer = (request: ViewerRequestSignal) => {
      if (!isCurrent()) return;
      const key = `${request.viewerUserId}:${request.viewerPeerId}`;
      const existing = hostPeersRef.current.get(key);
      if (existing) {
        if (existing.requestId === request.requestId) {
          if (existing.lastOffer && existing.channelReady) {
            const repeatedOffer: OfferSignal = {
              v: 1,
              auctionId,
              kind: "offer",
              from: hostPeerId,
              negotiationId: existing.negotiationId,
              sdp: existing.lastOffer,
              sentAt: Date.now(),
              sessionId,
              to: existing.viewerPeerId,
            };
            void sendToPeer(existing, repeatedOffer);
          }
          return;
        }
        closePeer(key, existing);
      }

      if (hostPeersRef.current.size >= MAX_AUCTION_STREAM_VIEWERS) {
        const fullSignal: StreamFullSignal = {
          v: 1,
          auctionId,
          kind: "stream-full",
          from: hostPeerId,
          sentAt: Date.now(),
          sessionId,
          to: request.viewerPeerId,
          viewerUserId: request.viewerUserId,
        };
        void sendSignal(announcementChannel, fullSignal);
        return;
      }

      const peerChannel = privateChannel(
        getAuctionViewerPeerTopic(
          auctionId,
          request.viewerUserId,
          request.viewerPeerId,
        ),
      );
      const peer: HostPeer = {
        channel: peerChannel,
        channelReady: false,
        connectionTimer: null,
        creatingOffer: false,
        disconnectTimer: null,
        lastOffer: null,
        negotiationId: createId(),
        pc: null,
        pendingCandidates: [],
        requestId: request.requestId,
        viewerPeerId: request.viewerPeerId,
        viewerUserId: request.viewerUserId,
      };
      hostPeersRef.current.set(key, peer);

      peerChannel
        .on("broadcast", { event: "auction-webrtc" }, (message: unknown) => {
          void handlePeerSignal(key, peer, message);
        })
        .subscribe((channelStatus) => {
          if (!isCurrent() || hostPeersRef.current.get(key) !== peer) return;
          if (channelStatus === "SUBSCRIBED") {
            peer.channelReady = true;
            void negotiate(peer);
          } else if (
            channelStatus === "CHANNEL_ERROR" ||
            channelStatus === "TIMED_OUT"
          ) {
            peer.channelReady = false;
          } else if (channelStatus === "CLOSED") {
            closePeer(key, peer);
          }
        });
    };

    requestsChannel
      .on("broadcast", { event: "auction-webrtc" }, (message: unknown) => {
        const signal = extractSignal(message, auctionId);
        if (signal?.kind === "viewer-request") acceptViewer(signal);
      })
      .subscribe((channelStatus) => {
        if (!isCurrent()) return;
        if (channelStatus === "SUBSCRIBED") {
          control.requestsReady = true;
          if (control.announcementReady) setStatus("live");
        } else if (
          channelStatus === "CHANNEL_ERROR" ||
          channelStatus === "TIMED_OUT"
        ) {
          control.requestsReady = false;
          setStatus("reconnecting");
        } else if (channelStatus === "CLOSED") {
          control.requestsReady = false;
          setStatus("error");
          setError("The viewer request channel closed.");
        }
      });

    announcementChannel.subscribe((channelStatus) => {
      if (!isCurrent()) return;
      if (channelStatus === "SUBSCRIBED") {
        control.announcementReady = true;
        void sendHeartbeat();
        if (control.heartbeatTimer === null) {
          control.heartbeatTimer = window.setInterval(
            () => void sendHeartbeat(),
            HOST_HEARTBEAT_INTERVAL_MS,
          );
        }
        if (control.requestsReady) setStatus("live");
      } else if (
        channelStatus === "CHANNEL_ERROR" ||
        channelStatus === "TIMED_OUT"
      ) {
        control.announcementReady = false;
        setStatus("reconnecting");
      } else if (channelStatus === "CLOSED") {
        control.announcementReady = false;
        setStatus("error");
        setError("The host streaming channel closed.");
      }
    });

    const handleTrackEnded = () => {
      if (
        isCurrent() &&
        stream.getTracks().every((track) => track.readyState === "ended")
      ) {
        setError("The camera and microphone stopped.");
        void stopStreaming();
      }
    };
    stream
      .getTracks()
      .forEach((track) => track.addEventListener("ended", handleTrackEnded));

    return true;
  }, [
    auctionId,
    cleanupHost,
    currentUserId,
    disposeHostPeer,
    enabled,
    hostUserId,
    isHost,
    mediaConstraints,
    resolvedIceServers,
    stopStreaming,
  ]);

  useEffect(() => {
    const lifecycle = ++lifecycleRef.current;
    cleanupViewer(true);
    cleanupHost(true, true);
    setError(null);

    if (!enabled || !auctionId) {
      setStatus("idle");
      return () => {
        lifecycleRef.current += 1;
        cleanupViewer(false);
        cleanupHost(true, false);
      };
    }
    if (!currentUserId) {
      setStatus("sign-in-required");
      return () => {
        lifecycleRef.current += 1;
        cleanupViewer(false);
        cleanupHost(true, false);
      };
    }
    if (isHost) {
      if (currentUserId !== hostUserId) {
        setError("Only this auction's host can start its live camera.");
        setStatus("error");
      } else {
        setStatus("idle");
      }
      return () => {
        lifecycleRef.current += 1;
        cleanupViewer(false);
        cleanupHost(true, false);
      };
    }

    let cancelled = false;
    setStatus("connecting");

    const setupViewer = async () => {
      try {
        await supabase.realtime.setAuth();
      } catch {
        if (!cancelled && lifecycle === lifecycleRef.current) {
          setError("Could not authenticate the private streaming channel.");
          setStatus("error");
        }
        return;
      }
      if (cancelled || lifecycle !== lifecycleRef.current) return;

      const viewerPeerId = createId();
      const topics = getAuctionWebRTCTopics(auctionId);
      const hostChannel = privateChannel(topics.host);
      const requestsChannel = privateChannel(topics.requests);
      const peerChannel = privateChannel(
        getAuctionViewerPeerTopic(
          auctionId,
          currentUserId,
          viewerPeerId,
        ),
      );
      const control: ViewerControl = {
        currentHostPeerId: null,
        currentNegotiationId: null,
        currentSessionId: null,
        fullRetryTimer: null,
        heartbeatTimer: null,
        handlingOffer: false,
        hostChannel,
        hostReady: false,
        isFull: false,
        lastAnswer: null,
        lastHeartbeatAt: 0,
        peerChannel,
        peerReady: false,
        pendingCandidates: new Map(),
        requestId: createId(),
        requestRetryTimer: null,
        requestsChannel,
        requestsReady: false,
        viewerPeerId,
      };
      viewerControlRef.current = control;

      const isCurrent = () =>
        !cancelled &&
        lifecycle === lifecycleRef.current &&
        viewerControlRef.current === control;

      const sendViewerRequest = async () => {
        if (
          !isCurrent() ||
          !control.requestsReady ||
          control.isFull ||
          viewerPcRef.current?.connectionState === "connected"
        ) {
          return;
        }
        const request: ViewerRequestSignal = {
          v: 1,
          auctionId,
          kind: "viewer-request",
          from: viewerPeerId,
          requestId: control.requestId,
          sentAt: Date.now(),
          viewerPeerId,
          viewerUserId: currentUserId,
        };
        setStatus(control.lastHeartbeatAt ? "connecting" : "waiting-for-host");
        const sent = await sendSignal(requestsChannel, request);
        if (!sent && isCurrent()) setStatus("reconnecting");
      };

      const resetViewerPeer = (newRequest: boolean) => {
        closeViewerPeer(true);
        control.currentHostPeerId = null;
        control.currentNegotiationId = null;
        control.currentSessionId = null;
        control.lastAnswer = null;
        if (newRequest) control.requestId = createId();
      };

      const candidateKey = (sessionId: string, negotiationId: string) =>
        `${sessionId}:${negotiationId}`;

      const sendViewerCandidate = (
        candidate: RTCIceCandidate,
        pc: RTCPeerConnection,
      ) => {
        if (
          !isCurrent() ||
          viewerPcRef.current !== pc ||
          !control.peerReady ||
          !control.currentHostPeerId ||
          !control.currentSessionId ||
          !control.currentNegotiationId
        ) {
          return;
        }
        const candidateSignal: IceCandidateSignal = {
          v: 1,
          auctionId,
          candidate: candidate.toJSON(),
          kind: "viewer-ice",
          from: viewerPeerId,
          negotiationId: control.currentNegotiationId,
          sentAt: Date.now(),
          sessionId: control.currentSessionId,
          to: control.currentHostPeerId,
        };
        void sendSignal(peerChannel, candidateSignal);
      };

      const ensureViewerPc = () => {
        if (
          viewerPcRef.current &&
          viewerPcRef.current.signalingState !== "closed"
        ) {
          return viewerPcRef.current;
        }

        const pc = new RTCPeerConnection({
          iceServers: resolvedIceServers,
        });
        viewerPcRef.current = pc;
        pc.onicecandidate = (event) => {
          if (event.candidate) sendViewerCandidate(event.candidate, pc);
        };
        pc.ontrack = (event) => {
          if (!isCurrent() || viewerPcRef.current !== pc) return;
          let stream = event.streams[0] ?? remoteStreamRef.current;
          if (!stream) {
            stream = new MediaStream();
            stream.addTrack(event.track);
          } else if (!stream.getTracks().includes(event.track)) {
            stream.addTrack(event.track);
          }
          remoteStreamRef.current = stream;
          setRemoteStream(stream);
        };
        pc.onconnectionstatechange = () => {
          if (!isCurrent() || viewerPcRef.current !== pc) return;
          if (pc.connectionState === "connected") {
            control.isFull = false;
            setError(null);
            setStatus("live");
          } else if (
            pc.connectionState === "disconnected" ||
            pc.connectionState === "connecting"
          ) {
            setStatus("reconnecting");
          } else if (pc.connectionState === "failed") {
            resetViewerPeer(true);
            setStatus("reconnecting");
            void sendViewerRequest();
          }
        };
        return pc;
      };

      const handleOffer = async (signal: OfferSignal) => {
        if (
          !isCurrent() ||
          signal.to !== viewerPeerId ||
          !control.peerReady
        ) {
          return;
        }

        if (
          control.currentSessionId === signal.sessionId &&
          control.currentNegotiationId === signal.negotiationId &&
          control.lastAnswer
        ) {
          const repeatedAnswer: AnswerSignal = {
            v: 1,
            auctionId,
            kind: "answer",
            from: viewerPeerId,
            negotiationId: signal.negotiationId,
            sdp: control.lastAnswer,
            sentAt: Date.now(),
            sessionId: signal.sessionId,
            to: signal.from,
          };
          await sendSignal(peerChannel, repeatedAnswer);
          return;
        }
        if (control.handlingOffer) return;

        if (
          control.currentSessionId &&
          control.currentSessionId !== signal.sessionId
        ) {
          resetViewerPeer(false);
        }

        const pc = ensureViewerPc();
        control.currentHostPeerId = signal.from;
        control.currentSessionId = signal.sessionId;
        control.currentNegotiationId = signal.negotiationId;
        control.lastAnswer = null;
        control.handlingOffer = true;
        setStatus("connecting");

        try {
          await pc.setRemoteDescription(signal.sdp);
          const key = candidateKey(
            signal.sessionId,
            signal.negotiationId,
          );
          const candidates = control.pendingCandidates.get(key) ?? [];
          control.pendingCandidates.delete(key);
          for (const candidate of candidates) {
            await pc.addIceCandidate(candidate);
          }

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          if (
            !isCurrent() ||
            viewerPcRef.current !== pc ||
            !pc.localDescription
          ) {
            return;
          }

          control.lastAnswer = {
            sdp: pc.localDescription.sdp,
            type: "answer",
          };
          const answerSignal: AnswerSignal = {
            v: 1,
            auctionId,
            kind: "answer",
            from: viewerPeerId,
            negotiationId: signal.negotiationId,
            sdp: control.lastAnswer,
            sentAt: Date.now(),
            sessionId: signal.sessionId,
            to: signal.from,
          };
          await sendSignal(peerChannel, answerSignal);
        } catch {
          resetViewerPeer(true);
          if (isCurrent()) {
            setError("The browser could not negotiate the live video.");
            setStatus("reconnecting");
            void sendViewerRequest();
          }
        } finally {
          control.handlingOffer = false;
        }
      };

      const handlePeerMessage = async (message: unknown) => {
        const signal = extractSignal(message, auctionId);
        if (!signal || !isCurrent()) return;

        if (signal.kind === "offer") {
          await handleOffer(signal);
          return;
        }
        if (
          signal.kind !== "host-ice" ||
          signal.to !== viewerPeerId ||
          signal.from !== control.currentHostPeerId
        ) {
          return;
        }

        const pc = viewerPcRef.current;
        if (
          pc &&
          pc.remoteDescription &&
          signal.sessionId === control.currentSessionId &&
          signal.negotiationId === control.currentNegotiationId
        ) {
          try {
            await pc.addIceCandidate(signal.candidate);
          } catch {
            // A later viewer retry will restart negotiation if ICE fails.
          }
          return;
        }

        const key = candidateKey(signal.sessionId, signal.negotiationId);
        const candidates = control.pendingCandidates.get(key) ?? [];
        if (candidates.length < 128) {
          candidates.push(signal.candidate);
          control.pendingCandidates.set(key, candidates);
        }
      };

      hostChannel
        .on("broadcast", { event: "auction-webrtc" }, (message: unknown) => {
          const signal = extractSignal(message, auctionId);
          if (!signal || !isCurrent()) return;

          if (signal.kind === "host-heartbeat") {
            control.lastHeartbeatAt = Date.now();
            setViewerCount(signal.viewerCount);
            if (
              control.currentSessionId &&
              control.currentSessionId !== signal.sessionId
            ) {
              resetViewerPeer(true);
            }
            if (viewerPcRef.current?.connectionState !== "connected") {
              void sendViewerRequest();
            }
          } else if (
            signal.kind === "host-stopped" &&
            (!control.currentSessionId ||
              control.currentSessionId === signal.sessionId)
          ) {
            resetViewerPeer(true);
            setViewerCount(0);
            setStatus("waiting-for-host");
          } else if (
            signal.kind === "stream-full" &&
            signal.to === viewerPeerId &&
            signal.viewerUserId === currentUserId
          ) {
            control.isFull = true;
            setStatus("full");
            if (control.fullRetryTimer !== null) {
              window.clearTimeout(control.fullRetryTimer);
            }
            control.fullRetryTimer = window.setTimeout(() => {
              control.fullRetryTimer = null;
              if (!isCurrent()) return;
              control.isFull = false;
              control.requestId = createId();
              void sendViewerRequest();
            }, HOST_HEARTBEAT_TIMEOUT_MS);
          }
        })
        .subscribe((channelStatus) => {
          if (!isCurrent()) return;
          if (channelStatus === "SUBSCRIBED") {
            control.hostReady = true;
          } else if (
            channelStatus === "CHANNEL_ERROR" ||
            channelStatus === "TIMED_OUT"
          ) {
            control.hostReady = false;
            if (viewerPcRef.current?.connectionState !== "connected") {
              setStatus("reconnecting");
            }
          } else if (channelStatus === "CLOSED") {
            control.hostReady = false;
            setStatus("error");
            setError("The host announcement channel closed.");
          }
        });

      peerChannel
        .on("broadcast", { event: "auction-webrtc" }, (message: unknown) => {
          void handlePeerMessage(message);
        })
        .subscribe((channelStatus) => {
          if (!isCurrent()) return;
          if (channelStatus === "SUBSCRIBED") {
            control.peerReady = true;
            if (control.requestsReady) void sendViewerRequest();
          } else if (
            channelStatus === "CHANNEL_ERROR" ||
            channelStatus === "TIMED_OUT"
          ) {
            control.peerReady = false;
            if (viewerPcRef.current?.connectionState !== "connected") {
              setStatus("reconnecting");
            }
          } else if (channelStatus === "CLOSED") {
            control.peerReady = false;
            setStatus("error");
            setError("The private video signaling channel closed.");
          }
        });

      requestsChannel.subscribe((channelStatus) => {
        if (!isCurrent()) return;
        if (channelStatus === "SUBSCRIBED") {
          control.requestsReady = true;
          if (control.peerReady) void sendViewerRequest();
        } else if (
          channelStatus === "CHANNEL_ERROR" ||
          channelStatus === "TIMED_OUT"
        ) {
          control.requestsReady = false;
          if (viewerPcRef.current?.connectionState !== "connected") {
            setStatus("reconnecting");
          }
        } else if (channelStatus === "CLOSED") {
          control.requestsReady = false;
          setStatus("error");
          setError("The stream request channel closed.");
        }
      });

      control.requestRetryTimer = window.setInterval(() => {
        if (
          isCurrent() &&
          viewerPcRef.current?.connectionState !== "connected"
        ) {
          void sendViewerRequest();
        }
      }, VIEWER_REQUEST_RETRY_MS);

      control.heartbeatTimer = window.setInterval(() => {
        if (
          !isCurrent() ||
          viewerPcRef.current?.connectionState === "connected"
        ) {
          return;
        }
        if (
          control.lastHeartbeatAt > 0 &&
          Date.now() - control.lastHeartbeatAt >
            HOST_HEARTBEAT_TIMEOUT_MS
        ) {
          setStatus("waiting-for-host");
        }
      }, HOST_HEARTBEAT_INTERVAL_MS);
    };

    void setupViewer();

    return () => {
      cancelled = true;
      lifecycleRef.current += 1;
      cleanupViewer(false);
      cleanupHost(true, false);
    };
  }, [
    auctionId,
    cleanupHost,
    cleanupViewer,
    closeViewerPeer,
    currentUserId,
    enabled,
    hostUserId,
    isHost,
    resolvedIceServers,
  ]);

  return {
    error,
    isStreaming,
    localStream,
    remoteStream,
    startStreaming,
    status,
    stopStreaming,
    viewerCount,
  };
};
