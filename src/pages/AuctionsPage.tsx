import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { usePlaidLink } from "react-plaid-link";
import { Car, Clock, Gavel, Users, Plus, X, Camera, Image, Wallet, AlertTriangle, Ban, Wifi, WifiOff, Loader2, Link } from "lucide-react";
import { BackButton } from "@/components/layout/BackButton";
import { AuctionTermsEditor } from "@/components/auctions/AuctionTermsEditor";
import { AuctionStreamPanel } from "@/components/auctions/AuctionStreamPanel";
import Footer from "@/components/layout/Footer";
import { useAuth } from "@/hooks/useAuth";
import { useAuctionRealtime } from "@/hooks/useAuctionRealtime";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { Link as RouterLink } from "react-router-dom";
import { toast } from "sonner";
import { validateMediaUrl } from "@/lib/mediaUrls";

type AuctionRow = Tables<"auctions">;
type VehicleRow = Tables<"vehicles">;
type BidTotalsRow = Tables<"auction_bid_totals">;
type AuctionStatus = "live" | "upcoming" | "ended";
type StreamMode = "none" | "webrtc" | "external";

type AuctionView = {
  id: string;
  creatorId: string;
  hostSuspended: boolean;
  bidStatsKnown: boolean;
  title: string;
  description: string | null;
  startTime: string;
  endTime: string;
  status: AuctionStatus;
  streamMode: StreamMode;
  streamUrl: string | null;
  vehicleId: string | null;
  vin: string | null;
  year: number | null;
  make: string | null;
  model: string | null;
  condition: string | null;
  bids: number;
  startingPrice: number;
  price: number;
};

const normalizeStatus = (status: string): AuctionStatus =>
  status === "live" || status === "ended" ? status : "upcoming";

const normalizeStreamMode = (
  mode: string | null | undefined,
  streamUrl: string | null,
): StreamMode => {
  if (mode === "none" || mode === "webrtc" || mode === "external") return mode;
  return streamUrl ? "external" : "webrtc";
};

const effectiveAuctionStatus = (auction: AuctionView, now: number) => {
  if (auction.status === "ended") return "ended";

  const start = new Date(auction.startTime).getTime();
  const end = new Date(auction.endTime).getTime();
  if (Number.isFinite(end) && now >= end) return "ended";
  if (auction.status === "live" || (Number.isFinite(start) && now >= start)) {
    return "live";
  }
  return "upcoming";
};

const formatAuctionTime = (auction: AuctionView, now: number) => {
  const status = effectiveAuctionStatus(auction, now);
  if (status === "ended") return "Ended";

  const target =
    status === "upcoming"
      ? new Date(auction.startTime).getTime()
      : new Date(auction.endTime).getTime();
  const difference = target - now;

  if (difference <= 0) {
    return status === "upcoming" ? "Starting now" : "Ending now";
  }

  const minutes = Math.ceil(difference / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder ? `${hours}h ${remainder}m` : `${hours}h`;
};

const isWebStreamUrl = (value: string) => {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" ||
      (url.protocol === "http:" &&
        (url.hostname === "localhost" || url.hostname === "127.0.0.1"))
    );
  } catch {
    return false;
  }
};

const getErrorMessage = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

// `manage` is the separate Host & Manage page. Without it (Join Auction and all
// normal browsing) the page is watch-and-bid only for every role.
const AuctionsPage = ({ manage = false }: { manage?: boolean }) => {
  const { role, user, roleLoading, canHostAuctions } = useAuth();
  const isAdmin = role === "admin";
  const [filter, setFilter] = useState<"all" | "live" | "upcoming" | "ended">("all");
  const [auctions, setAuctions] = useState<AuctionView[]>([]);
  const [selectedAuctionId, setSelectedAuctionId] = useState<string | null>(null);
  const [loadingAuctions, setLoadingAuctions] = useState(true);
  const [showHostModal, setShowHostModal] = useState(false);
  const [hosting, setHosting] = useState(false);
  const canHost = canHostAuctions;
  const [bidAmount, setBidAmount] = useState("");
  const [placing, setPlacing] = useState(false);
  const [bankConnected, setBankConnected] = useState(false);
  const [bankBalance, setBankBalance] = useState<number | null>(null);
  const [isBlacklisted, setIsBlacklisted] = useState(false);
  const [connectingBank, setConnectingBank] = useState(false);
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const [hostForm, setHostForm] = useState({
    title: "",
    description: "",
    streamMode: "webrtc" as StreamMode,
    streamUrl: "",
    vin: "",
    make: "",
    model: "",
    year: String(new Date().getFullYear()),
    condition: "Good",
    startingPrice: "",
    startNow: true,
    startTime: "",
    endTime: "",
  });
  const [clock, setClock] = useState(() => Date.now());

  // Dealers manage their own auctions; administrators keep oversight of all.
  const pageAuctions =
    manage && !isAdmin
      ? auctions.filter((auction) => auction.creatorId === user?.id)
      : auctions;
  const selectedAuction =
    pageAuctions.find((auction) => auction.id === selectedAuctionId) ??
    pageAuctions[0] ??
    null;
  const selectedAuctionStatus = selectedAuction
    ? effectiveAuctionStatus(selectedAuction, clock)
    : null;

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const fetchAuctions = useCallback(async () => {
    const { data: auctionRows, error: auctionError } = await supabase
      .from("auctions")
      .select("*")
      .order("start_time", { ascending: true });

    if (auctionError) {
      setLoadingAuctions(false);
      toast.error("Could not load live auctions");
      return;
    }

    const auctionIds = auctionRows.map((auction) => auction.id);
    let vehicles: VehicleRow[] = [];
    let bidStatsKnown = true;
    let bidStats: {
      vehicle_id: string;
      bid_count: number;
      current_bid: number;
    }[] = [];

    if (auctionIds.length) {
      const { data: vehicleRows, error: vehicleError } = await supabase
        .from("vehicles")
        .select("*")
        .in("auction_id", auctionIds);

      if (vehicleError) {
        setLoadingAuctions(false);
        toast.error("Could not load auction vehicles");
        return;
      }

      vehicles = vehicleRows;
      const vehicleIds = vehicles.map((vehicle) => vehicle.id);

      if (vehicleIds.length) {
        const { data: statsRows, error: statsError } = await supabase
          .from("auction_bid_totals")
          .select("vehicle_id, bid_count, current_bid")
          .in("vehicle_id", vehicleIds);
        if (!statsError) bidStats = statsRows;
        else bidStatsKnown = false;
      }
    }

    const nextAuctions = auctionRows.map((auction): AuctionView => {
      const vehicle = vehicles.find(
        (candidate) => candidate.auction_id === auction.id,
      );
      const stats = vehicle
        ? bidStats.find((row) => row.vehicle_id === vehicle.id)
        : null;
      const startingPrice = Number(auction.starting_price);

      return {
        id: auction.id,
        creatorId: auction.creator_id,
        hostSuspended: auction.host_suspended,
        bidStatsKnown,
        title: auction.title,
        description: auction.description,
        startTime: auction.start_time,
        endTime: auction.end_time,
        status: normalizeStatus(auction.status),
        streamMode: normalizeStreamMode(
          auction.stream_mode,
          auction.stream_url,
        ),
        streamUrl: auction.stream_url,
        vehicleId: vehicle?.id ?? null,
        vin: vehicle?.vin ?? null,
        year: vehicle?.year ?? null,
        make: vehicle?.make ?? null,
        model: vehicle?.model ?? null,
        condition: vehicle?.condition ?? null,
        bids: vehicles.filter((v) => v.auction_id === auction.id).reduce((count, v) => count + Number(bidStats.find((row) => row.vehicle_id === v.id)?.bid_count ?? 0), 0),
        startingPrice,
        price: Math.max(startingPrice, Number(stats?.current_bid ?? 0)),
      };
    });

    setAuctions(nextAuctions);
    setSelectedAuctionId((current) => {
      if (current && nextAuctions.some((auction) => auction.id === current)) {
        return current;
      }
      return nextAuctions[0]?.id ?? null;
    });
    setLoadingAuctions(false);
  }, []);

  const handleAuctionChange = useCallback(
    (payload: RealtimePostgresChangesPayload<AuctionRow>) => {
      if (payload.eventType === "DELETE") {
        const deletedId = (payload.old as Partial<AuctionRow>).id;
        setAuctions((current) =>
          current.filter((auction) => auction.id !== deletedId),
        );
        return;
      }

      // The auction and vehicle are committed together, but Realtime publishes
      // only the auction row. Refetch once so the new vehicle is immediately
      // available for bidding.
      if (payload.eventType === "INSERT") {
        void fetchAuctions();
        return;
      }

      const changed = payload.new as AuctionRow;
      setAuctions((current) => {
        const existing = current.find((auction) => auction.id === changed.id);
        const next: AuctionView = {
          id: changed.id,
          creatorId: changed.creator_id,
          hostSuspended: changed.host_suspended,
          bidStatsKnown: existing?.bidStatsKnown ?? false,
          title: changed.title,
          description: changed.description,
          startTime: changed.start_time,
          endTime: changed.end_time,
          status: normalizeStatus(changed.status),
          streamMode: normalizeStreamMode(
            changed.stream_mode,
            changed.stream_url,
          ),
          streamUrl: changed.stream_url,
          vehicleId: existing?.vehicleId ?? null,
          vin: existing?.vin ?? null,
          year: existing?.year ?? null,
          make: existing?.make ?? null,
          model: existing?.model ?? null,
          condition: existing?.condition ?? null,
          bids: existing?.bids ?? 0,
          startingPrice: Number(changed.starting_price),
          price: Math.max(
            (existing?.bids ?? 0) > 0 ? existing?.price ?? 0 : 0,
            Number(changed.starting_price),
          ),
        };

        return current.map((auction) =>
          auction.id === changed.id ? next : auction,
        );
      });
    },
    [fetchAuctions],
  );

  const handleBidTotalsChange = useCallback(
    (payload: RealtimePostgresChangesPayload<BidTotalsRow>) => {
      void payload;
      void fetchAuctions();
    },
    [fetchAuctions],
  );

  const realtimeStatus = useAuctionRealtime({
    onAuctionChange: handleAuctionChange,
    onBidTotalsChange: handleBidTotalsChange,
    onConnected: fetchAuctions,
  });

  useEffect(() => {
    void fetchAuctions();
  }, [fetchAuctions]);

  useEffect(() => {
    if (!user) return;

    const check = async () => {
      // Check bank connection (using safe view that excludes access_token)
      const { data: plaidConn } = await supabase
        .from("plaid_connections_safe")
        .select("available_balance")
        .eq("user_id", user.id)
        .limit(1);
      if (plaidConn && plaidConn.length > 0) {
        setBankConnected(true);
        setBankBalance(Number(plaidConn[0].available_balance));
      }

      // Check blacklist status
      const { data: blacklist } = await supabase
        .from("blacklisted_bidders")
        .select("id")
        .eq("user_id", user.id)
        .is("reinstated_at", null)
        .limit(1);
      setIsBlacklisted((blacklist && blacklist.length > 0) || false);
    };
    check();
  }, [user]);

  const connectBank = async () => {
    if (!user) { toast.error("Please sign in first"); return; }
    setConnectingBank(true);
    try {
      const { data, error } = await supabase.functions.invoke("plaid-link-token");
      if (error) throw error;
      if (data?.link_token) {
        setLinkToken(data.link_token);
      } else {
        throw new Error("No link token received");
      }
    } catch (error: unknown) {
      toast.error(
        getErrorMessage(error, "Failed to initialize bank connection"),
      );
    }
    setConnectingBank(false);
  };

  const onPlaidSuccess = useCallback(async (publicToken: string) => {
    try {
      const { data, error } = await supabase.functions.invoke("plaid-exchange-token", {
        body: { public_token: publicToken },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setBankConnected(true);
      setBankBalance(data.balance ?? null);
      setLinkToken(null);
      toast.success("Bank account connected successfully!");
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to connect bank account"));
    }
  }, []);

  const { open: openPlaidLink, ready: plaidReady } = usePlaidLink({
    token: linkToken,
    onSuccess: onPlaidSuccess,
    onExit: () => setLinkToken(null),
  });

  useEffect(() => {
    if (linkToken && plaidReady) {
      openPlaidLink();
    }
  }, [linkToken, plaidReady, openPlaidLink]);

  const handlePlaceBid = async () => {
    if (!user) { toast.error("Please sign in to bid"); return; }
    if (!selectedAuction?.vehicleId) {
      toast.error("This auction does not have a vehicle available for bidding");
      return;
    }
    const amount = parseFloat(bidAmount);
    if (!amount || amount <= 0) { toast.error("Enter a valid bid amount"); return; }
    if (amount <= selectedAuction.price) { toast.error("Bid must be higher than current price"); return; }

    setPlacing(true);
    try {
      const { data, error } = await supabase.functions.invoke("verify-bid", {
        body: { bid_amount: amount, vehicle_id: selectedAuction.vehicleId },
      });

      if (error) throw error;
      if (data?.error) {
        if (data.blacklisted) {
          setIsBlacklisted(true);
          toast.error(data.error);
        } else if (data.needs_bank) {
          toast.error(data.error);
        } else if (data.insufficient_funds) {
          toast.error(data.error);
          setBankBalance(data.balance);
        } else {
          toast.error(data.error);
        }
      } else {
        toast.success("Bid placed successfully!");
        setBidAmount("");
        if (data.balance !== undefined) setBankBalance(data.balance);
        if (realtimeStatus !== "connected") void fetchAuctions();
      }
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to place bid"));
    }
    setPlacing(false);
  };

  const filtered =
    filter === "all"
      ? pageAuctions
      : pageAuctions.filter(
          (auction) => effectiveAuctionStatus(auction, clock) === filter,
        );

  const handleHostAuction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canHost) {
      toast.error("Only approved dealers and brokers can host auctions");
      return;
    }
    if (!hostForm.title.trim()) { toast.error("Title is required"); return; }
    if (
      hostForm.streamMode === "external" &&
      Boolean(validateMediaUrl(hostForm.streamUrl.trim()))
    ) {
      toast.error(validateMediaUrl(hostForm.streamUrl.trim()) || "Enter a valid HTTPS stream URL");
      return;
    }
    if (!hostForm.make.trim() || !hostForm.model.trim()) {
      toast.error("Vehicle make and model are required");
      return;
    }

    const vehicleYear = Number(hostForm.year);
    const startingPrice = Number(hostForm.startingPrice);
    if (
      !Number.isInteger(vehicleYear) ||
      vehicleYear < 1886 ||
      vehicleYear > new Date().getFullYear() + 1
    ) {
      toast.error("Enter a valid vehicle year");
      return;
    }
    if (
      !hostForm.startingPrice.trim() ||
      !Number.isFinite(startingPrice) ||
      startingPrice < 0
    ) {
      toast.error("Enter a valid starting price");
      return;
    }

    const start = hostForm.startNow
      ? new Date()
      : new Date(hostForm.startTime);
    const end = new Date(hostForm.endTime);
    if (Number.isNaN(start.getTime())) {
      toast.error("Choose a valid auction start time");
      return;
    }
    if (Number.isNaN(end.getTime()) || end <= start) {
      toast.error("End time must be after the auction starts");
      return;
    }

    setHosting(true);
    try {
      const { data: createdAuctionId, error } = await supabase.rpc(
        "create_auction_with_vehicle",
        {
          _title: hostForm.title.trim(),
          _description: hostForm.description.trim(),
          _start_time: start.toISOString(),
          _end_time: end.toISOString(),
          _stream_mode: hostForm.streamMode,
          _stream_url:
            hostForm.streamMode === "external"
              ? hostForm.streamUrl.trim()
              : "",
          _vin: hostForm.vin.trim(),
          _make: hostForm.make.trim(),
          _model: hostForm.model.trim(),
          _year: vehicleYear,
          _condition: hostForm.condition,
          _starting_price: startingPrice,
        },
      );

      if (error) {
        toast.error(error.message || "Could not create the auction");
        return;
      }

      toast.success(
        hostForm.streamMode === "webrtc"
          ? "Auction created. Open it and press Go Live to start your camera."
          : "Auction created and connected to the live floor",
      );
      if (createdAuctionId) setSelectedAuctionId(createdAuctionId);
      setShowHostModal(false);
      setHostForm({
        title: "",
        description: "",
        streamMode: "webrtc",
        streamUrl: "",
        vin: "",
        make: "",
        model: "",
        year: String(new Date().getFullYear()),
        condition: "Good",
        startingPrice: "",
        startNow: true,
        startTime: "",
        endTime: "",
      });
      void fetchAuctions();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Could not create the auction"));
    } finally {
      setHosting(false);
    }
  };

  if (manage && (roleLoading || (!canHost && !isAdmin))) {
    return (
      <div className="min-h-full flex flex-col">
        <div className="flex-1 p-4 md:p-6">
          <BackButton />
          {roleLoading ? (
            <div className="flex min-h-64 items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <span className="sr-only">Checking your access</span>
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-card px-6 py-16 text-center">
              <h1 className="font-heading text-xl font-bold text-foreground">Host & Manage Auctions</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Only approved dealers and brokers can host auctions.
              </p>
              <RouterLink to="/auctions" className="mt-4 inline-block text-sm font-semibold text-primary hover:underline">
                Watch and bid on auctions
              </RouterLink>
            </div>
          )}
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-full flex flex-col">
      <div className="flex-1 p-4 md:p-6">
        <BackButton />
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-heading font-bold text-foreground md:text-3xl">
              <Gavel className="inline h-7 w-7 text-primary mr-2" />
              {manage ? "Host & Manage Auctions" : "Vehicle Auctions"}
            </h1>
            <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
              <span>{manage ? "Go live and edit auctions" : "Bid on vehicles in real-time"}</span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  realtimeStatus === "connected"
                    ? "bg-badge-customer/10 text-badge-customer"
                    : "bg-accent/10 text-accent"
                }`}
                role="status"
                aria-live="polite"
              >
                {realtimeStatus === "connected" ? (
                  <Wifi className="h-3 w-3" />
                ) : realtimeStatus === "connecting" ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <WifiOff className="h-3 w-3" />
                )}
                {realtimeStatus === "connected"
                  ? "Live updates connected"
                  : realtimeStatus === "connecting"
                    ? "Connecting live updates"
                    : realtimeStatus === "reconnecting"
                      ? "Reconnecting live updates"
                      : "Live updates offline"}
              </span>
            </div>
          </div>
          {manage && canHost && (
            <button
              aria-label="Host Auction"
              onClick={() => setShowHostModal(true)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 sm:w-auto"
            >
              <Plus className="h-3.5 w-3.5" /> Host Auction
            </button>
          )}
        </div>

        {/* Bank Connection & Blacklist Status */}
        {user && !manage && (
          <div className="mb-4 space-y-2">
            {isBlacklisted && (
              <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3">
                <Ban className="h-4 w-4 text-destructive shrink-0" />
                <p className="text-xs text-destructive font-medium">
                  Your account is blacklisted from bidding. Contact the administrator for review.
                </p>
              </div>
            )}
            {!bankConnected && !isBlacklisted && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-accent/30 bg-accent/10 px-4 py-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-accent shrink-0" />
                  <p className="text-xs text-accent font-medium">Connect your bank account to place bids</p>
                </div>
                <button onClick={connectBank} disabled={connectingBank}
                  className="flex items-center gap-1.5 rounded-lg bg-gradient-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50 shrink-0">
                  <Wallet className="h-3 w-3" /> {connectingBank ? "Connecting..." : "Connect Bank"}
                </button>
              </div>
            )}
            {bankConnected && !isBlacklisted && (
              <div className="flex items-center gap-2 rounded-lg border border-badge-customer/30 bg-badge-customer/10 px-4 py-2">
                <Wallet className="h-4 w-4 text-badge-customer shrink-0" />
                <p className="text-xs text-badge-customer font-medium">
                  Bank connected • Available: ${bankBalance?.toLocaleString() ?? "—"}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Filters */}
        <div className="flex gap-2 mb-6 overflow-x-auto pb-1">
          {(["all", "live", "upcoming", "ended"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-medium capitalize transition-colors ${
                filter === f
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              {f === "live" && "🔴 "}
              {f}
            </button>
          ))}
        </div>

        {loadingAuctions ? (
          <div className="flex min-h-64 items-center justify-center rounded-xl border border-border bg-card">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <span className="ml-2 text-sm text-muted-foreground">
              Loading live auctions…
            </span>
          </div>
        ) : selectedAuction ? (
        <div className="grid gap-6 lg:grid-cols-5">
          {/* Stream Area */}
          <div className="lg:col-span-3">
            <div className="rounded-xl border border-border bg-card overflow-hidden shadow-card">
              <AuctionStreamPanel
                auctionId={selectedAuction.id}
                auctionTitle={selectedAuction.title}
                creatorId={selectedAuction.creatorId}
                currentUserId={user?.id ?? null}
                auctionStatus={selectedAuctionStatus ?? "upcoming"}
                streamMode={selectedAuction.streamMode}
                streamUrl={selectedAuction.streamUrl}
                hosting={manage && canHost}
              />
              <div className="p-5">
                <h2 className="font-heading text-xl font-bold text-foreground">{selectedAuction.title}</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  VIN: {selectedAuction.vin ?? "Not added yet"}
                </p>
                <div className="mt-4 grid grid-cols-3 gap-3">
                  <div className="rounded-lg bg-secondary p-3 text-center">
                    <p className="text-xs text-muted-foreground">Current Bid</p>
                    <p className="font-heading text-lg font-bold text-primary">${selectedAuction.price.toLocaleString()}</p>
                  </div>
                  <div className="rounded-lg bg-secondary p-3 text-center">
                    <p className="text-xs text-muted-foreground">Total Bids</p>
                    <p className="font-heading text-lg font-bold text-foreground">{selectedAuction.bids}</p>
                  </div>
                  <div className="rounded-lg bg-secondary p-3 text-center">
                    <p className="text-xs text-muted-foreground">Time Left</p>
                    <p className="font-heading text-lg font-bold text-accent">
                      {formatAuctionTime(selectedAuction, clock)}
                    </p>
                  </div>
                </div>
                {manage && (
                  <AuctionTermsEditor auction={selectedAuction} userId={user?.id ?? null} role={role} hostApproved={canHost} onSaved={fetchAuctions} />
                )}
                {!manage && selectedAuctionStatus === "live" && (
                  <div className="mt-4">
                    {!user ? (
                      <p className="text-xs text-muted-foreground text-center py-2">Sign in to place a bid</p>
                    ) : !selectedAuction.vehicleId ? (
                      <p className="text-xs text-muted-foreground text-center py-2">
                        Bidding opens when the auctioneer adds the vehicle details
                      </p>
                    ) : isBlacklisted ? (
                      <p className="text-xs text-destructive text-center py-2">Your account is blacklisted from bidding</p>
                    ) : !bankConnected ? (
                      <p className="text-xs text-accent text-center py-2">Connect your bank account to bid</p>
                    ) : (
                      <div className="flex gap-2">
                        <input
                          type="number"
                          value={bidAmount}
                          onChange={(e) => setBidAmount(e.target.value)}
                          placeholder={`Min $${(selectedAuction.price + 100).toLocaleString()}`}
                          className="flex-1 rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                        />
                        <button
                          onClick={handlePlaceBid}
                          disabled={placing}
                          className="rounded-lg bg-gradient-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                        >
                          {placing ? "Verifying..." : "Place Bid"}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Auction List */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="font-heading text-lg font-bold text-foreground">Auctions</h3>
            {filtered.map((auction) => (
              <motion.button
                key={auction.id}
                onClick={() => setSelectedAuctionId(auction.id)}
                whileHover={{ scale: 1.01 }}
                className={`w-full text-left rounded-xl border p-3 transition-colors ${
                  selectedAuction.id === auction.id
                    ? "border-primary/50 bg-primary/5"
                    : "border-border bg-card hover:border-primary/20"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary">
                    <Car className="h-5 w-5 text-muted-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">{auction.title}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs font-bold text-primary">${auction.price.toLocaleString()}</span>
                      <span className="text-xs text-muted-foreground">•</span>
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Users className="h-3 w-3" /> {auction.bids}
                      </span>
                      <span className="text-xs text-muted-foreground">•</span>
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="h-3 w-3" /> {formatAuctionTime(auction, clock)}
                      </span>
                    </div>
                  </div>
                  {effectiveAuctionStatus(auction, clock) === "live" && (
                    <span className="shrink-0 h-2 w-2 rounded-full bg-destructive animate-pulse" />
                  )}
                </div>
              </motion.button>
            ))}
          </div>
        </div>
        ) : (
          <div className="rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center">
            <Gavel className="mx-auto h-10 w-10 text-muted-foreground/40" />
            <h2 className="mt-3 font-heading text-lg font-bold text-foreground">
              {manage ? "You have no auctions yet" : "No auctions are scheduled"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {manage
                ? "Press Host Auction to create your first one."
                : "New auctions will appear here instantly when an auctioneer creates one."}
            </p>
          </div>
        )}
      </div>

      {/* Host Auction Modal */}
      <AnimatePresence>
        {manage && canHost && showHostModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            onClick={() => setShowHostModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-heading text-lg font-bold text-foreground">Host an Auction</h3>
                <button aria-label="Close Host Auction modal" onClick={() => setShowHostModal(false)} className="text-muted-foreground hover:text-foreground">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleHostAuction} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Auction Title *</label>
                  <input
                    value={hostForm.title}
                    onChange={(e) => setHostForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="e.g. 2021 BMW M4 Competition"
                    required
                    className="w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Description</label>
                  <textarea
                    value={hostForm.description}
                    onChange={(e) => setHostForm((f) => ({ ...f, description: e.target.value }))}
                    placeholder="Describe the vehicle..."
                    rows={3}
                    className="w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none resize-none"
                  />
                </div>

                <fieldset className="space-y-3 rounded-xl border border-border bg-secondary/40 p-4">
                  <legend className="px-1 text-sm font-medium text-foreground">
                    Vehicle details
                  </legend>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <label className="text-xs font-medium text-muted-foreground">
                      Year *
                      <input
                        type="number"
                        min="1886"
                        max={new Date().getFullYear() + 1}
                        value={hostForm.year}
                        onChange={(event) =>
                          setHostForm((form) => ({
                            ...form,
                            year: event.target.value,
                          }))
                        }
                        required
                        className="mt-1 w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                      />
                    </label>
                    <label className="text-xs font-medium text-muted-foreground">
                      Make *
                      <input
                        value={hostForm.make}
                        onChange={(event) =>
                          setHostForm((form) => ({
                            ...form,
                            make: event.target.value,
                          }))
                        }
                        placeholder="BMW"
                        required
                        maxLength={100}
                        className="mt-1 w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                      />
                    </label>
                    <label className="text-xs font-medium text-muted-foreground">
                      Model *
                      <input
                        value={hostForm.model}
                        onChange={(event) =>
                          setHostForm((form) => ({
                            ...form,
                            model: event.target.value,
                          }))
                        }
                        placeholder="M4"
                        required
                        maxLength={100}
                        className="mt-1 w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <label className="text-xs font-medium text-muted-foreground sm:col-span-2">
                      VIN
                      <input
                        value={hostForm.vin}
                        onChange={(event) =>
                          setHostForm((form) => ({
                            ...form,
                            vin: event.target.value,
                          }))
                        }
                        placeholder="Optional"
                        maxLength={32}
                        className="mt-1 w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm uppercase text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                      />
                    </label>
                    <label className="text-xs font-medium text-muted-foreground">
                      Condition
                      <select
                        value={hostForm.condition}
                        onChange={(event) =>
                          setHostForm((form) => ({
                            ...form,
                            condition: event.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                      >
                        {["Like New", "Excellent", "Good", "Fair", "Poor"].map(
                          (condition) => (
                            <option key={condition} value={condition}>
                              {condition}
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                  </div>
                  <label className="block text-xs font-medium text-muted-foreground">
                    Starting bid *
                    <div className="relative mt-1">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                        $
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={hostForm.startingPrice}
                        onChange={(event) =>
                          setHostForm((form) => ({
                            ...form,
                            startingPrice: event.target.value,
                          }))
                        }
                        placeholder="25000"
                        required
                        className="w-full rounded-lg border border-border bg-secondary py-2 pl-7 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                      />
                    </div>
                  </label>
                </fieldset>

                <div className="space-y-3">
                  <label className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <input
                      type="checkbox"
                      checked={hostForm.startNow}
                      onChange={(event) =>
                        setHostForm((form) => ({
                          ...form,
                          startNow: event.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded border-border accent-primary"
                    />
                    Start this auction now
                  </label>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {!hostForm.startNow && (
                      <label className="text-xs font-medium text-muted-foreground">
                        Starts
                        <input
                          type="datetime-local"
                          value={hostForm.startTime}
                          onChange={(event) =>
                            setHostForm((form) => ({
                              ...form,
                              startTime: event.target.value,
                            }))
                          }
                          required
                          className="mt-1 w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                        />
                      </label>
                    )}
                    <label className="text-xs font-medium text-muted-foreground">
                      Ends
                      <input
                        type="datetime-local"
                        value={hostForm.endTime}
                        onChange={(event) =>
                          setHostForm((form) => ({
                            ...form,
                            endTime: event.target.value,
                          }))
                        }
                        required
                        className="mt-1 w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-3">Streaming Option</label>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <button
                      type="button"
                      aria-label="Use browser camera"
                      onClick={() =>
                        setHostForm((form) => ({
                          ...form,
                          streamMode: "webrtc",
                        }))
                      }
                      className={`flex flex-col items-center gap-2 rounded-xl border p-4 transition-colors ${
                        hostForm.streamMode === "webrtc"
                          ? "border-primary bg-primary/5"
                          : "border-border bg-secondary hover:border-primary/30"
                      }`}
                    >
                      <Camera className="h-6 w-6 text-primary" />
                      <span className="text-xs font-medium text-foreground">
                        Browser Camera
                      </span>
                      <span className="text-[10px] text-muted-foreground text-center">
                        Go live from this device
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label="Use hosted stream URL"
                      onClick={() =>
                        setHostForm((form) => ({
                          ...form,
                          streamMode: "external",
                        }))
                      }
                      className={`flex flex-col items-center gap-2 rounded-xl border p-4 transition-colors ${
                        hostForm.streamMode === "external"
                          ? "border-primary bg-primary/5"
                          : "border-border bg-secondary hover:border-primary/30"
                      }`}
                    >
                      <Link className="h-6 w-6 text-primary" />
                      <span className="text-xs font-medium text-foreground">
                        Hosted URL
                      </span>
                      <span className="text-[10px] text-muted-foreground text-center">
                        Use a streaming provider
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label="Create auction without video"
                      onClick={() =>
                        setHostForm((form) => ({
                          ...form,
                          streamMode: "none",
                        }))
                      }
                      className={`flex flex-col items-center gap-2 rounded-xl border p-4 transition-colors ${
                        hostForm.streamMode === "none"
                          ? "border-primary bg-primary/5"
                          : "border-border bg-secondary hover:border-primary/30"
                      }`}
                    >
                      <Image className="h-6 w-6 text-accent" />
                      <span className="text-xs font-medium text-foreground">
                        No Video
                      </span>
                      <span className="text-[10px] text-muted-foreground text-center">
                        Vehicle listing only
                      </span>
                    </button>
                  </div>
                  {hostForm.streamMode === "webrtc" && (
                    <p className="mt-3 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs leading-5 text-muted-foreground">
                      After creating the auction, open it on this device and
                      press <span className="font-semibold text-foreground">Go Live</span>.
                      Your browser will ask for camera and microphone access.
                    </p>
                  )}
                  {hostForm.streamMode === "external" && (
                    <label className="mt-3 block text-xs font-medium text-muted-foreground">
                      Live stream URL
                      <input
                        type="url"
                        value={hostForm.streamUrl}
                        onChange={(event) =>
                          setHostForm((form) => ({
                            ...form,
                            streamUrl: event.target.value,
                          }))
                        }
                        placeholder="https://cdn.example.com/live-stream.webm"
                        required
                        className="mt-1 w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                      />
                      <span className="mt-1 block font-normal">
                        Use a browser-playable HTTPS video or live-stream URL.
                      </span>
                    </label>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={hosting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {hosting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Gavel className="h-4 w-4" />
                  )}
                  {hosting ? "Creating auction…" : "Create Auction"}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <Footer />
    </div>
  );
};

export default AuctionsPage;
