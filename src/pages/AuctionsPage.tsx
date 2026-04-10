import { useState } from "react";
import { motion } from "framer-motion";
import { Car, Clock, Gavel, Users, Zap, Play } from "lucide-react";
import { BackButton } from "@/components/layout/BackButton";
import Footer from "@/components/layout/Footer";

const mockAuctions = [
  { id: 1, title: "2021 BMW M4 Competition", bids: 23, price: 42500, time: "2h 15m", condition: "Excellent", vin: "WBA3N7C5XFK123456", year: 2021, make: "BMW", model: "M4", status: "live" as const, streaming: false },
  { id: 2, title: "2019 Ford F-150 Raptor", bids: 18, price: 38200, time: "45m", condition: "Good", vin: "1FTFW1RE5KFC12345", year: 2019, make: "Ford", model: "F-150", status: "live" as const, streaming: true },
  { id: 3, title: "2022 Tesla Model 3 LR", bids: 31, price: 35800, time: "1h 30m", condition: "Like New", vin: "5YJ3E1EA7NF123456", year: 2022, make: "Tesla", model: "Model 3", status: "live" as const, streaming: false },
  { id: 4, title: "2020 Chevrolet Corvette C8", bids: 0, price: 55000, time: "Starts in 3h", condition: "Excellent", vin: "1G1Y62D48L5123456", year: 2020, make: "Chevrolet", model: "Corvette", status: "upcoming" as const, streaming: false },
  { id: 5, title: "2018 Porsche 911 Carrera", bids: 45, price: 72000, time: "Ended", condition: "Good", vin: "WP0AA2A91JS123456", year: 2018, make: "Porsche", model: "911", status: "ended" as const, streaming: false },
];

const AuctionsPage = () => {
  const [filter, setFilter] = useState<"all" | "live" | "upcoming" | "ended">("all");
  const [selectedAuction, setSelectedAuction] = useState(mockAuctions[0]);

  const filtered = filter === "all" ? mockAuctions : mockAuctions.filter((a) => a.status === filter);

  return (
    <div className="min-h-full flex flex-col">
      <div className="flex-1 p-4 md:p-6">
        <BackButton />
        <div className="mb-6">
          <h1 className="text-2xl font-heading font-bold text-foreground md:text-3xl">
            <Gavel className="inline h-7 w-7 text-primary mr-2" />
            Vehicle Auctions
          </h1>
          <p className="text-sm text-muted-foreground">Bid on vehicles in real-time</p>
        </div>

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
                  <p className="px-6 text-center text-sm text-muted-foreground">
                    The auction host for this auction is not streaming this auction
                  </p>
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
                  <div className="mt-4 flex gap-2">
                    <input
                      type="number"
                      placeholder="Enter bid amount..."
                      className="flex-1 rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                    />
                    <button className="rounded-lg bg-gradient-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90">
                      Place Bid
                    </button>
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
      <Footer />
    </div>
  );
};

export default AuctionsPage;
