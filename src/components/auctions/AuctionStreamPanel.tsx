import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  Camera,
  Clock3,
  Loader2,
  LogIn,
  Radio,
  RotateCcw,
  ShieldAlert,
  Users,
  VideoOff,
  Volume2,
  VolumeX,
  WifiOff,
} from "lucide-react";
import { useLiveMedia } from "@/hooks/useLiveMedia";
import { useExternalMedia } from "@/hooks/useExternalMedia";

type AuctionStatus = "live" | "upcoming" | "ended";
type StreamMode = "none" | "webrtc" | "external";
type PlaybackStatus =
  | "idle"
  | "loading"
  | "playing"
  | "paused"
  | "ended"
  | "error";

export type AuctionStreamPanelProps = {
  auctionId: string;
  auctionTitle: string;
  creatorId: string;
  currentUserId: string | null;
  auctionStatus: AuctionStatus;
  streamMode: StreamMode;
  streamUrl: string | null;
  /** Only the Host & Manage page sets this. Everywhere else is watch-only, owners included. */
  hosting?: boolean;
};

const busyStatuses = new Set([
  "requesting",
  "requesting_media",
  "requesting-permission",
  "starting",
  "joining",
  "connecting",
  "reconnecting",
  "negotiating",
  "stopping",
]);

const messageFromError = (error: unknown) => {
  if (!error) return "";
  if (error instanceof Error) return error.message;
  return typeof error === "string" ? error : "Something went wrong";
};

const readableStatus = (status: string) => {
  if (!status || status === "idle") return "Camera off";
  return status
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
};

const EmptyState = ({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) => (
  <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
    <div className="flex h-11 w-11 items-center justify-center rounded-full border border-cyan-400/20 bg-cyan-400/10 text-cyan-300">
      {icon}
    </div>
    <p className="mt-3 text-sm font-semibold text-white">{title}</p>
    <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-400">
      {description}
    </p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const AuctionStreamPanel = ({
  auctionId,
  auctionTitle,
  creatorId,
  currentUserId,
  auctionStatus,
  streamMode,
  streamUrl,
  hosting = false,
}: AuctionStreamPanelProps) => {
  const isHost = hosting && Boolean(currentUserId && currentUserId === creatorId);
  const externalVideoRef = useRef<HTMLVideoElement>(null);
  const rtcVideoRef = useRef<HTMLVideoElement>(null);
  const [externalPlayback, setExternalPlayback] =
    useState<PlaybackStatus>("idle");
  const [rtcPlayback, setRtcPlayback] = useState<PlaybackStatus>("idle");
  const [soundEnabled, setSoundEnabled] = useState(false);

  const media = useLiveMedia({kind: 'auction', auctionId}, currentUserId, isHost);
  const {status,error,localStream,remoteStream,viewerCount,isStreaming,join:startStreaming,leave:stopStreaming} = media;
  const externalError = useExternalMedia(externalVideoRef, streamUrl, streamMode === 'external' && auctionStatus === 'live');
  useEffect(() => {
    if (streamMode === 'webrtc' && auctionStatus === 'live' && currentUserId && !isHost) void startStreaming();
    if (auctionStatus !== 'live' && media.status !== 'idle' && media.status !== 'stopped' && media.status !== 'sign-in-required') void stopStreaming();
  }, [auctionId, auctionStatus, streamMode, currentUserId, isHost, startStreaming, stopStreaming]);

  const statusName = String(status ?? "idle").toLowerCase();
  const errorMessage = messageFromError(error);
  const activeRtcStream = isHost ? localStream : remoteStream;
  const isBusy = busyStatuses.has(statusName);
  const capacityReached =
    statusName.includes("capacity") ||
    statusName.includes("full") ||
    /capacity|room is full|viewer limit/i.test(errorMessage);
  const permissionDenied =
    statusName.includes("denied") ||
    /permission|notallowederror|camera access/i.test(errorMessage);
  const rtcFailed =
    statusName.includes("error") ||
    statusName.includes("failed") ||
    Boolean(errorMessage);

  const viewerLabel = useMemo(
    () => `${viewerCount} ${viewerCount === 1 ? "viewer" : "viewers"}`,
    [viewerCount],
  );

  useEffect(() => {
    setExternalPlayback(
      streamMode === "external" && streamUrl ? "loading" : "idle",
    );
    setSoundEnabled(false);
  }, [auctionId, streamMode, streamUrl]);

  useEffect(() => {
    const video = rtcVideoRef.current;
    if (!video) return;

    video.srcObject = activeRtcStream;
    setRtcPlayback(activeRtcStream ? "loading" : "idle");

    if (activeRtcStream) {
      video.muted = true;
      void video.play().catch(() => {
        setRtcPlayback("paused");
      });
    }

    return () => {
      if (video.srcObject === activeRtcStream) video.srcObject = null;
    };
  }, [activeRtcStream]);

  useEffect(() => {
    const video = rtcVideoRef.current;
    if (video) video.muted = isHost || !soundEnabled;
  }, [activeRtcStream, isHost, soundEnabled]);

  const toggleSound = () => {
    const video =
      streamMode === "external"
        ? externalVideoRef.current
        : rtcVideoRef.current;
    const nextEnabled = !soundEnabled;
    if (nextEnabled && streamMode === "webrtc") void media.enableAudio();
    setSoundEnabled(nextEnabled);

    if (video) {
      video.muted = !nextEnabled;
      if (nextEnabled) void video.play().catch(() => undefined);
    }
  };

  const retryExternalPlayback = () => {
    const video = externalVideoRef.current;
    if (!video) return;
    setExternalPlayback("loading");
    video.load();
    void video.play().catch(() => {
      setExternalPlayback("paused");
    });
  };

  const retryRtcPlayback = () => {
    const video = rtcVideoRef.current;
    if (!video) return;
    setRtcPlayback("loading");
    void video.play().catch(() => {
      setRtcPlayback("error");
    });
  };

  const handleStart = () => {
    void Promise.resolve(startStreaming()).catch(() => undefined);
  };

  const handleStop = () => {
    void Promise.resolve(stopStreaming()).catch(() => undefined);
  };

  const soundButton = (
    <button
      type="button"
      onClick={toggleSound}
      aria-label={soundEnabled ? "Mute live stream" : "Unmute live stream"}
      className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/65 text-white backdrop-blur transition-colors hover:border-cyan-300/50 hover:text-cyan-200"
    >
      {soundEnabled ? (
        <Volume2 className="h-4 w-4" />
      ) : (
        <VolumeX className="h-4 w-4" />
      )}
    </button>
  );

  const hostControls = (
    <div className="flex flex-wrap items-center gap-2">
      {localStream && <>
        <button type="button" onClick={() => void media.toggleMicrophone()} className="rounded-lg bg-black/70 px-3 py-2 text-xs text-white">{media.muted ? "Unmute Microphone" : "Mute Microphone"}</button>
        <button type="button" onClick={() => void media.switchCamera()} className="rounded-lg bg-black/70 px-3 py-2 text-xs text-white">Switch Camera</button>
      </>}
      {isStreaming || localStream ? (
        <button
          type="button"
          onClick={handleStop}
          disabled={statusName === "stopping"}
          className="inline-flex items-center gap-1.5 rounded-lg bg-red-500 px-3 py-2 text-xs font-semibold text-white shadow-lg shadow-red-950/30 transition hover:bg-red-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {statusName === "stopping" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <VideoOff className="h-3.5 w-3.5" />
          )}
          {statusName === "stopping" ? "Stopping…" : "Stop stream"}
        </button>
      ) : (
        <button
          type="button"
          onClick={handleStart}
          disabled={isBusy || auctionStatus !== "live"}
          className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-2 text-xs font-bold text-slate-950 shadow-lg shadow-cyan-950/30 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:bg-slate-600 disabled:text-slate-300"
        >
          {isBusy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Camera className="h-3.5 w-3.5" />
          )}
          {isBusy ? "Starting camera…" : "Enable camera & Go Live"}
        </button>
      )}
    </div>
  );

  const renderExternalStream = () => {
    if (!streamUrl) {
      return (
        <EmptyState
          icon={<Radio className="h-5 w-5" />}
          title="Waiting for the auctioneer"
          description="The live video link has not been started yet. Auction details and bidding remain available."
        />
      );
    }

    return (
      <>
        <video
          key={streamUrl}
          ref={externalVideoRef}
          controls
          autoPlay
          muted={!soundEnabled}
          playsInline
          onLoadStart={() => setExternalPlayback("loading")}
          onPlaying={() => setExternalPlayback("playing")}
          onWaiting={() => setExternalPlayback("loading")}
          onStalled={() => setExternalPlayback("loading")}
          onPause={() => setExternalPlayback("paused")}
          onEnded={() => setExternalPlayback("ended")}
          onError={() => setExternalPlayback("error")}
          className="h-full w-full bg-slate-950 object-contain"
          aria-label={`Live stream for ${auctionTitle}`}
        >
          Your browser does not support this live video.
        </video>

        {externalPlayback === "playing" && (
          <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-red-500/95 px-2.5 py-1 text-[11px] font-bold text-white shadow-lg">
            <Radio className="h-3 w-3" /> LIVE
          </div>
        )}
        {externalPlayback === "loading" && (
          <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
            <Loader2 className="h-3 w-3 animate-spin text-cyan-300" />
            Connecting video
          </div>
        )}
        {externalPlayback === "paused" && (
          <div className="absolute left-3 top-3 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
            Stream paused
          </div>
        )}
        {externalPlayback === "ended" && (
          <div className="absolute inset-0 bg-slate-950">
            <EmptyState
              icon={<VideoOff className="h-5 w-5" />}
              title="The video stream has ended"
              description="You can continue following the auction details and bids."
            />
          </div>
        )}
        {(externalPlayback === "error" || externalError) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/95 px-6 text-center">
            <WifiOff className="h-8 w-8 text-amber-300" />
            <p className="mt-2 text-sm font-semibold text-white">
              Live video is unavailable
            </p>
            <p className="mt-1 max-w-sm text-xs text-slate-400">
              {externalError || "The source may be offline or unsupported. Bidding remains available."}
            </p>
            <button
              type="button"
              onClick={retryExternalPlayback}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-cyan-300/40 bg-cyan-400/10 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/20"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Retry video
            </button>
          </div>
        )}
        {externalPlayback !== "error" && externalPlayback !== "ended" && (
          <div className="absolute right-3 top-3">{soundButton}</div>
        )}
      </>
    );
  };

  const renderWebRtcStream = () => {
    if (!currentUserId && !isHost) {
      return (
        <EmptyState
          icon={<LogIn className="h-5 w-5" />}
          title="Sign in to watch live video"
          description="Authentication is required to join this auction’s secure camera stream."
        />
      );
    }

    if (capacityReached && !isHost) {
      return (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="The live room is at capacity"
          description="Keep this page open and try again shortly. Auction details and bidding remain available."
        />
      );
    }

    if (isHost && permissionDenied && !localStream) {
      return (
        <EmptyState
          icon={<ShieldAlert className="h-5 w-5" />}
          title="Camera permission is blocked"
          description="Allow camera and microphone access in your browser settings, then try again."
          action={hostControls}
        />
      );
    }

    if (rtcFailed && !activeRtcStream) {
      return (
        <EmptyState
          icon={<WifiOff className="h-5 w-5" />}
          title={
            isHost
              ? "Could not start the camera"
              : "Could not connect to live video"
          }
          description={
            errorMessage ||
            (isHost
              ? "Check your camera, microphone, and connection before retrying."
              : "The auctioneer may be reconnecting. Please try again shortly.")
          }
          action={isHost ? hostControls : <button type="button" onClick={() => void startStreaming()} className="rounded-lg border border-cyan-300/40 px-3 py-2 text-xs text-cyan-200">Rejoin stream</button>}
        />
      );
    }

    if (!activeRtcStream) {
      return (
        <EmptyState
          icon={
            isBusy ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Camera className="h-5 w-5" />
            )
          }
          title={
            isHost
              ? isBusy
                ? "Preparing your camera"
                : "Your camera is off"
              : isBusy
                ? "Connecting to live video"
                : "Waiting for the auctioneer"
          }
          description={
            isHost
              ? "Your browser will ask for camera and microphone permission. A muted preview appears here."
              : "The camera stream has not started yet. This view will connect automatically."
          }
          action={isHost ? hostControls : <button type="button" onClick={() => void startStreaming()} className="rounded-lg border border-cyan-300/40 px-3 py-2 text-xs text-cyan-200">Rejoin stream</button>}
        />
      );
    }

    return (
      <>
        <video
          ref={rtcVideoRef}
          autoPlay
          muted={isHost || !soundEnabled}
          playsInline
          onLoadStart={() => setRtcPlayback("loading")}
          onPlaying={() => setRtcPlayback("playing")}
          onWaiting={() => setRtcPlayback("loading")}
          onStalled={() => setRtcPlayback("loading")}
          onPause={() => setRtcPlayback("paused")}
          onEnded={() => setRtcPlayback("ended")}
          onError={() => setRtcPlayback("error")}
          className="h-full w-full bg-slate-950 object-cover"
          aria-label={
            isHost
              ? `Camera preview for ${auctionTitle}`
              : `Live camera stream for ${auctionTitle}`
          }
        />

        {statusName === "live" && rtcPlayback === "playing" && (
          <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-red-500/95 px-2.5 py-1 text-[11px] font-bold text-white shadow-lg">
            <Radio className="h-3 w-3" />
            {isHost ? "YOU ARE LIVE" : "LIVE"}
          </div>
        )}
        {rtcPlayback === "loading" && (
          <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
            <Loader2 className="h-3 w-3 animate-spin text-cyan-300" />
            {isHost ? "Preparing preview" : "Connecting video"}
          </div>
        )}
        {rtcPlayback === "paused" && (
          <div className="absolute left-3 top-3 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
            {isHost ? "Preview paused" : "Stream paused"}
          </div>
        )}
        {rtcPlayback === "error" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/95 px-6 text-center">
            <WifiOff className="h-8 w-8 text-amber-300" />
            <p className="mt-2 text-sm font-semibold text-white">
              Video playback was interrupted
            </p>
            <button
              type="button"
              onClick={retryRtcPlayback}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-cyan-300/40 bg-cyan-400/10 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/20"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Retry video
            </button>
          </div>
        )}

        <div className="absolute right-3 top-3 flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/65 px-2.5 py-1 text-[11px] font-medium text-slate-200 backdrop-blur">
            <Users className="h-3 w-3 text-cyan-300" />
            {viewerLabel}
          </span>
          {!isHost && <button type="button" onClick={toggleSound} className="rounded-lg bg-black/70 px-2 py-2 text-xs text-white">{soundEnabled ? "Mute Sound" : "Tap to Enable Sound"}</button>}
          <button type="button" onClick={() => void rtcVideoRef.current?.requestFullscreen?.()} aria-label="Fullscreen stream" className="rounded-lg bg-black/70 px-2 py-2 text-xs text-white">⛶</button>
        </div>

        {isHost && (
          <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-3">
            <span className="rounded-full border border-white/10 bg-black/65 px-2.5 py-1 text-[11px] font-medium text-slate-300 backdrop-blur">
              {readableStatus(statusName)}
            </span>
            {hostControls}
          </div>
        )}
      </>
    );
  };

  const renderContent = () => {
    if (auctionStatus === "ended") {
      return (
        <EmptyState
          icon={<VideoOff className="h-5 w-5" />}
          title="This auction has ended"
          description="The live video is no longer available."
        />
      );
    }

    if (auctionStatus === "upcoming") {
      return (
        <EmptyState
          icon={<Clock3 className="h-5 w-5" />}
          title="Live video starts with the auction"
          description={
            isHost && streamMode === "webrtc"
              ? "Your camera controls will unlock when the auction goes live."
              : "This panel will connect automatically when the auctioneer starts."
          }
        />
      );
    }

    if (streamMode === "external") return renderExternalStream();
    if (streamMode === "webrtc") return renderWebRtcStream();

    return (
      <EmptyState
        icon={<VideoOff className="h-5 w-5" />}
        title="This auction is not streaming video"
        description="Vehicle details and live bidding remain available below."
      />
    );
  };

  return (
    <section
      className="relative flex h-48 w-full items-center justify-center overflow-hidden bg-slate-950 md:h-64"
      aria-label={`${auctionTitle} stream`}
      aria-live="polite"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,hsl(188_86%_45%_/_0.12),transparent_48%)]" />
      <div className="relative h-full w-full">{renderContent()}</div>
    </section>
  );
};
