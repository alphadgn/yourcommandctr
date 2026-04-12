import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { usePlaidLink } from "react-plaid-link";
import { Car, Clock, Gavel, Users, Zap, Play, Plus, X, Camera, Image, Wallet, AlertTriangle, Ban } from "lucide-react";
import { BackButton } from "@/components/layout/BackButton";
import Footer from "@/components/layout/Footer";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const mockAuctions = [
  { id: 1, title: "2021 BMW M4 Competition", bids: 23, price: 42500, time: "2h 15m", condition: "Excellent", vin: "WBA3N7C5XFK123456", year: 2021, make: "BMW", model: "M4", status: "live" as const, streaming: false },
  { id: 2, title: "2019 Ford F-150 Raptor", bids: 18, price: 38200, time: "45m", condition: "Good", vin: "1FTFW1RE5KFC12345", year: 2019, make: "Ford", model: "F-150", status: "live" as const, streaming: true },
  { id: 3, title: "2022 Tesla Model 3 LR", bids: 31, price: 35800, time: "1h 30m", condition: "Like New", vin: "5YJ3E1EA7NF123456", year: 2022, make: "Tesla", model: "Model 3", status: "live" as const, streaming: false },
  { id: 4, title: "2020 Chevrolet Corvette C8", bids: 0, price: 55000, time: "Starts in 3h", condition: "Excellent", vin: "1G1Y62D48L5123456", year: 2020, make: "Chevrolet", model: "Corvette", status: "upcoming" as const, streaming: false },
  { id: 5, title: "2018 Porsche 911 Carrera", bids: 45, price: 72000, time: "Ended", condition: "Good", vin: "WP0AA2A91JS123456", year: 2018, make: "Porsche", model: "911", status: "ended" as const, streaming: false },
];

const AuctionsPage = () => {
  const { role, user } = useAuth();
  const isAdmin = role === "admin";
  const [filter, setFilter] = useState<"all" | "live" | "upcoming" | "ended">("all");
  const [selectedAuction, setSelectedAuction] = useState(mockAuctions[0]);
  const [showHostModal, setShowHostModal] = useState(false);
  const [canHost, setCanHost] = useState(false);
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
    streaming: false,
    startNow: true,
    startTime: "",
    endTime: "",
  });

  useEffect(() => {
    if (!user) return;
    if (isAdmin) { setCanHost(true); }
    const check = async () => {
      if (!isAdmin) {
        const { data } = await supabase
          .from("businesses")
          .select("id")
          .eq("owner_id", user.id)
          .eq("subscription_active", true)
          .limit(1);
        setCanHost((data && data.length > 0) || false);
      }

      // Check bank connection (using safe view that excludes access_token)
      const { data: plaidConn } = await supabase
        .from("plaid_connections_safe" as any)
        .select("available_balance")
        .eq("user_id", user.id)
        .limit(1) as { data: { available_balance: number }[] | null };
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
  }, [user, isAdmin]);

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
    } catch (err: any) {
      toast.error(err.message || "Failed to initialize bank connection");
    }
    setConnectingBank(false);
  };

  const onPlaidSuccess = useCallback(async (publicToken: string, metadata: any) => {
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
    } catch (err: any) {
      toast.error(err.message || "Failed to connect bank account");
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
    const amount = parseFloat(bidAmount);
    if (!amount || amount <= 0) { toast.error("Enter a valid bid amount"); return; }
    if (amount <= selectedAuction.price) { toast.error("Bid must be higher than current price"); return; }

    setPlacing(true);
    try {
      const { data, error } = await supabase.functions.invoke("verify-bid", {
        body: { bid_amount: amount, vehicle_id: "demo-vehicle-id" },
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
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to place bid");
    }
    setPlacing(false);
  };

  const filtered = filter === "all" ? mockAuctions : mockAuctions.filter((a) => a.status === filter);

  const handleHostAuction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hostForm.title.trim()) { toast.error("Title is required"); return; }
    toast.success("Auction created! (Demo)");
    setShowHostModal(false);
    setHostForm({ title: "", description: "", streaming: false, startNow: true, startTime: "", endTime: "" });
  };

  return (
    <div className="min-h-full flex flex-col">
      <div className="flex-1 p-4 md:p-6">
        <BackButton />
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-heading font-bold text-foreground md:text-3xl">
              <Gavel className="inline h-7 w-7 text-primary mr-2" />
              Vehicle Auctions
            </h1>
            <p className="text-sm text-muted-foreground">Bid on vehicles in real-time</p>
          </div>
          {canHost && (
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
        {user && (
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

        <div className="grid gap-6 lg:grid-cols-5">
          {/* Stream Area */}
          <div className="lg:col-span-3">
            <div className="rounded-xl border border-border bg-card overflow-hidden shadow-card">
              <div className="relative h-48 bg-secondary flex items-center justify-center md:h-64">
                {selectedAuction.streaming ? (
                  <>
                    <Car className="h-16 w-16 text-muted-foreground/20" />
                    <div className="absolute top-3 left-3 flex items-center gap-1 rounded-full bg-destructive/90 px-2.5 py-1 text-xs font-bold text-destructive-foreground">
                      <Zap className="h-3 w-3" /> LIVE
                    </div>
                    <button className="absolute inset-0 flex items-center justify-center bg-surface-overlay/30">
                      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/80 text-primary-foreground">
                        <Play className="h-6 w-6 ml-1" />
                      </div>
                    </button>
                  </>
                ) : (
                  <div className="flex flex-col items-center gap-2 px-6">
                    <Image className="h-12 w-12 text-muted-foreground/30" />
                    <p className="text-center text-sm text-muted-foreground">
                      The auction host is not streaming — vehicle photo will be displayed here
                    </p>
                  </div>
                )}
              </div>
              <div className="p-5">
                <h2 className="font-heading text-xl font-bold text-foreground">{selectedAuction.title}</h2>
                <p className="mt-1 text-xs text-muted-foreground">VIN: {selectedAuction.vin}</p>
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
                    <p className="font-heading text-lg font-bold text-accent">{selectedAuction.time}</p>
                  </div>
                </div>
                {selectedAuction.status === "live" && (
                  <div className="mt-4">
                    {!user ? (
                      <p className="text-xs text-muted-foreground text-center py-2">Sign in to place a bid</p>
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
                onClick={() => setSelectedAuction(auction)}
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
                        <Clock className="h-3 w-3" /> {auction.time}
                      </span>
                    </div>
                  </div>
                  {auction.status === "live" && (
                    <span className="shrink-0 h-2 w-2 rounded-full bg-destructive animate-pulse" />
                  )}
                </div>
              </motion.button>
            ))}
          </div>
        </div>
      </div>

      {/* Host Auction Modal */}
      <AnimatePresence>
        {showHostModal && (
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

                <div>
                  <label className="block text-sm font-medium text-foreground mb-3">Streaming Option</label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      aria-label="Stream Live"
                      onClick={() => setHostForm((f) => ({ ...f, streaming: true }))}
                      className={`flex flex-col items-center gap-2 rounded-xl border p-4 transition-colors ${
                        hostForm.streaming ? "border-primary bg-primary/5" : "border-border bg-secondary hover:border-primary/30"
                      }`}
                    >
                      <Camera className="h-6 w-6 text-primary" />
                      <span className="text-xs font-medium text-foreground">Stream Live</span>
                      <span className="text-[10px] text-muted-foreground text-center">Broadcast live video</span>
                    </button>
                    <button
                      type="button"
                      aria-label="Photo Only"
                      onClick={() => setHostForm((f) => ({ ...f, streaming: false }))}
                      className={`flex flex-col items-center gap-2 rounded-xl border p-4 transition-colors ${
                        !hostForm.streaming ? "border-primary bg-primary/5" : "border-border bg-secondary hover:border-primary/30"
                      }`}
                    >
                      <Image className="h-6 w-6 text-accent" />
                      <span className="text-xs font-medium text-foreground">Photo Only</span>
                      <span className="text-[10px] text-muted-foreground text-center">Upload vehicle photos</span>
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:opacity-90"
                >
                  <Gavel className="h-4 w-4" />
                  Create Auction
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
