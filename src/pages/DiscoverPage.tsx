import { useEffect, useState } from "react";
import { Map, Search, Filter } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

const typeColors: Record<string, string> = {
  dealer: "text-badge-dealer",
  repair: "text-badge-customer",
  tow: "text-accent",
  parts_store: "text-primary",
  title_service: "text-badge-broker",
  broker: "text-badge-broker",
};

const DiscoverPage = () => {
  const [businesses, setBusinesses] = useState<Tables<"businesses">[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const fetchBusinesses = async () => {
      const { data } = await supabase
        .from("businesses")
        .select("*")
        .order("created_at", { ascending: false });
      setBusinesses(data || []);
      setLoading(false);
    };
    fetchBusinesses();
  }, []);

  const filtered = businesses.filter(
    (b) =>
      b.name.toLowerCase().includes(search.toLowerCase()) ||
      b.type.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-full p-4 md:p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-heading font-bold text-foreground md:text-3xl">Discover Services</h1>
        <p className="text-sm text-muted-foreground">Find automotive services near you</p>
      </div>

      <div className="flex gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or type..."
            className="w-full rounded-lg border border-border bg-secondary pl-10 pr-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
          />
        </div>
        <button className="flex items-center gap-2 rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground hover:bg-muted">
          <Filter className="h-4 w-4" /> Filter
        </button>
      </div>

      {/* Map Placeholder */}
      <div className="relative mb-6 h-64 overflow-hidden rounded-xl border border-border bg-card md:h-80">
        <div className="absolute inset-0 bg-gradient-hero flex items-center justify-center">
          <div className="text-center">
            <Map className="mx-auto h-12 w-12 text-muted-foreground/30" />
            <p className="mt-2 text-sm text-muted-foreground">Interactive map view</p>
            <p className="text-xs text-muted-foreground/60">{filtered.length} businesses visible</p>
          </div>
        </div>
        {filtered.slice(0, 5).map((_, i) => (
          <div
            key={i}
            className="absolute h-3 w-3 rounded-full bg-primary animate-pulse-glow"
            style={{
              top: `${25 + Math.random() * 50}%`,
              left: `${15 + Math.random() * 70}%`,
            }}
          />
        ))}
      </div>

      {/* Business List */}
      <div className="space-y-3">
        {loading ? (
          <div className="flex justify-center py-8">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : filtered.length === 0 ? (
          <p className="text-center text-sm text-muted-foreground py-8">
            No businesses found. {businesses.length === 0 ? "Businesses with active subscriptions will appear here." : "Try a different search."}
          </p>
        ) : (
          filtered.map((biz) => (
            <div
              key={biz.id}
              className="flex items-center gap-4 rounded-xl border border-border bg-card p-4 shadow-card transition-colors hover:border-primary/30"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary">
                <Map className={`h-5 w-5 ${typeColors[biz.type] || "text-muted-foreground"}`} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-heading font-bold text-foreground truncate">{biz.name}</h3>
                  {biz.subscription_active && <span className="h-2 w-2 rounded-full bg-badge-customer shrink-0" />}
                </div>
                <p className="text-xs text-muted-foreground capitalize">{biz.type.replace("_", " ")}</p>
              </div>
              <div className="text-right shrink-0">
                <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                  biz.subscription_active ? "bg-badge-customer/15 text-badge-customer" : "bg-secondary text-muted-foreground"
                }`}>
                  {biz.subscription_active ? "Premium" : "Free"}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default DiscoverPage;
