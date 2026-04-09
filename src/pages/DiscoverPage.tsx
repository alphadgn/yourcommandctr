import { Map, Search, Filter } from "lucide-react";

const DiscoverPage = () => {
  const businesses = [
    { name: "City Auto Dealers", type: "dealer", distance: "0.5 mi", rating: 4.8, active: true },
    { name: "Mike's Auto Repair", type: "repair", distance: "1.2 mi", rating: 4.6, active: true },
    { name: "QuickTow Services", type: "tow", distance: "2.1 mi", rating: 4.3, active: true },
    { name: "AutoParts Plus", type: "parts_store", distance: "0.8 mi", rating: 4.5, active: true },
    { name: "Pro Title Services", type: "title_service", distance: "3.4 mi", rating: 4.7, active: false },
  ];

  const typeColors: Record<string, string> = {
    dealer: "text-badge-dealer",
    repair: "text-badge-customer",
    tow: "text-accent",
    parts_store: "text-primary",
    title_service: "text-badge-broker",
    broker: "text-badge-broker",
  };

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
            <p className="mt-2 text-sm text-muted-foreground">Interactive map coming soon</p>
            <p className="text-xs text-muted-foreground/60">Connect Lovable Cloud to enable map features</p>
          </div>
        </div>
        {/* Simulated map dots */}
        {[
          { top: "30%", left: "25%" },
          { top: "50%", left: "60%" },
          { top: "40%", left: "45%" },
          { top: "65%", left: "30%" },
          { top: "35%", left: "70%" },
        ].map((pos, i) => (
          <div
            key={i}
            className="absolute h-3 w-3 rounded-full bg-primary animate-pulse-glow"
            style={{ top: pos.top, left: pos.left }}
          />
        ))}
      </div>

      {/* Business List */}
      <div className="space-y-3">
        {businesses.map((biz, i) => (
          <div
            key={i}
            className="flex items-center gap-4 rounded-xl border border-border bg-card p-4 shadow-card transition-colors hover:border-primary/30"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary">
              <Map className={`h-5 w-5 ${typeColors[biz.type] || "text-muted-foreground"}`} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-heading font-bold text-foreground truncate">{biz.name}</h3>
                {biz.active && <span className="h-2 w-2 rounded-full bg-badge-customer shrink-0" />}
              </div>
              <p className="text-xs text-muted-foreground capitalize">{biz.type.replace("_", " ")} • {biz.distance}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-sm font-semibold text-foreground">⭐ {biz.rating}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default DiscoverPage;
