import { useEffect, useState, useRef } from "react";
import { Search, Filter, Plus, MapPin, X, Info, Shield, FileText, Wrench, Truck, Star, ChevronDown, ChevronUp, Package, Recycle } from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster";
import "leaflet.markercluster/dist/MarkerCluster.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import { BackButton } from "@/components/layout/BackButton";
import Footer from "@/components/layout/Footer";
import { toast } from "sonner";
import { AnimatePresence, motion } from "framer-motion";
import { formatDirectionsHref, formatPhoneHref, handleExternalProtocolClick, openExternalProtocol } from "@/lib/contactLinks";
import BusinessReviews from "@/components/reviews/BusinessReviews";
import { textLabel } from "@/lib/mapLabels";

interface Business {
  id: string;
  name: string;
  type: string;
  description: string | null;
  location_lat: number | null;
  location_lng: number | null;
  phone: string | null;
  street_address: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  visible_on_map: boolean;
  subscription_active: boolean;
  created_at: string;
  updated_at: string;
  owner_id: string;
  open_time?: string | null;
  close_time?: string | null;
  open_days?: string[] | null;
}

const DiscoverBusinessCard = ({ biz, isAdmin, toggleSubscription, formatAddress, getStatusColor, isBusinessOpen, is24Hour, avgRating, reviewCount }: {
  biz: Business; isAdmin: boolean; toggleSubscription: (id: string) => void;
  formatAddress: (b: Business) => string | null; getStatusColor: (b: Business) => string;
  isBusinessOpen: (b: Business) => boolean; is24Hour: (b: Business) => boolean;
  avgRating: number; reviewCount: number;
}) => {
  const [showReviews, setShowReviews] = useState(false);
  const dotColor = getStatusColor(biz);
  const open = isBusinessOpen(biz);
  const _is24h = is24Hour(biz);
  const address = formatAddress(biz);
  const isInsurance = biz.type === "insurance_provider";

  return (
    <div className="rounded-xl border border-border bg-card shadow-card transition-colors hover:border-primary/30">
      <div className="flex items-start gap-4 p-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary mt-0.5">
          {isInsurance ? (
            <Shield className="h-4 w-4 text-[#8B5CF6]" />
          ) : (
            <div className="h-3 w-3 rounded-full" style={{ backgroundColor: dotColor }} />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-heading font-bold text-foreground truncate">{biz.name}</h3>
            {reviewCount > 0 && (
              <div className="flex items-center gap-1 shrink-0">
                <Star className="h-3 w-3 fill-accent text-accent" />
                <span className="text-xs font-semibold text-accent">{avgRating.toFixed(1)}</span>
                <span className="text-[10px] text-muted-foreground">({reviewCount})</span>
              </div>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{getBusinessTypeLabel(biz.type)}</p>
          {address && (
            <a href={formatDirectionsHref(address)} target="_blank" rel="noopener noreferrer" aria-label={`Directions to ${biz.name}: ${address}`} className="text-xs text-primary hover:underline mt-1 flex items-center gap-1">
              <MapPin className="h-3 w-3 shrink-0" /> {address}
            </a>
          )}
          {biz.phone && (
            <a
              href={formatPhoneHref(biz.phone)}
              onClick={(event) => handleExternalProtocolClick(event, formatPhoneHref(biz.phone))}
              target="_top"
              rel="noopener noreferrer"
              className="text-xs text-primary mt-1 hover:underline block"
            >
              📞 {biz.phone}
            </a>
          )}
          {biz.subscription_active && !isInsurance && (
            <p className={`text-[10px] font-medium mt-0.5 ${_is24h ? "text-pink-400" : open ? "text-badge-customer" : "text-destructive"}`}>
              {_is24h ? "● Open 24 Hours" : open ? "● Open" : "● Closed"}
            </p>
          )}
          <button
            onClick={() => setShowReviews(!showReviews)}
            className="flex items-center gap-1 text-[10px] text-primary hover:underline mt-1"
          >
            <Star className="h-3 w-3" />
            {showReviews ? "Hide Reviews" : "Reviews & Ratings"}
            {showReviews ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        </div>
        <div className="text-right shrink-0 flex flex-col items-end gap-1">
          {isInsurance ? (
            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#8B5CF6]/15 text-[#8B5CF6]">Insurance</span>
          ) : (
            <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${biz.subscription_active ? "bg-badge-customer/15 text-badge-customer" : "bg-secondary text-muted-foreground"}`}>
              {biz.subscription_active ? "Premium" : "Free"}
            </span>
          )}
          {isAdmin && (
            <button
              onClick={() => toggleSubscription(biz.id)}
              className={`text-[10px] font-medium px-2 py-0.5 rounded-full transition-colors ${
                biz.subscription_active ? "bg-destructive/15 text-destructive hover:bg-destructive/25" : "bg-badge-customer/15 text-badge-customer hover:bg-badge-customer/25"
              }`}
            >
              {biz.subscription_active ? "Hide" : "Show"}
            </button>
          )}
        </div>
      </div>
      {showReviews && (
        <div className="px-4 pb-4">
          <BusinessReviews businessId={biz.id} businessName={biz.name} />
        </div>
      )}
    </div>
  );
};


const serviceFilters = [
  { key: "title_service", label: "Title Svc", icon: FileText },
  { key: "tow", label: "Towing", icon: Truck },
  { key: "repair", label: "Repair Shops", icon: Wrench },
  { key: "insurance_provider", label: "Insurance Co", icon: Shield },
  { key: "auto_parts_new", label: "Auto Parts (N)", icon: Package },
  { key: "auto_parts_used", label: "Auto Parts (U)", icon: Recycle },
] as const;

type ServiceFilter = (typeof serviceFilters)[number]["key"];

const defaultActiveFilters: ServiceFilter[] = serviceFilters.map((filter) => filter.key);

const serviceFilterLabels: Record<ServiceFilter, string> = Object.fromEntries(
  serviceFilters.map((filter) => [filter.key, filter.label]),
) as Record<ServiceFilter, string>;

const serviceTypeAliases: Record<ServiceFilter, string[]> = {
  title_service: ["title_service"],
  tow: ["tow", "towing_service"],
  repair: ["repair", "repair_shop"],
  insurance_provider: ["insurance_provider"],
  auto_parts_new: ["auto_parts_new", "parts_store"],
  auto_parts_used: ["auto_parts_used"],
};

const serviceTypeToFilter = new Map<string, ServiceFilter>(
  Object.entries(serviceTypeAliases).flatMap(([filter, aliases]) =>
    aliases.map((alias) => [alias, filter as ServiceFilter] as const),
  ),
);

const normalizeBusinessType = (type: string): ServiceFilter | null => serviceTypeToFilter.get(type) ?? null;

const getBusinessTypeLabel = (type: string) => {
  const normalizedType = normalizeBusinessType(type);
  return normalizedType ? serviceFilterLabels[normalizedType] : type.replace(/_/g, " " );
};

// Haversine distance in miles
const haversineDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const R = 3958.8;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const is24Hour = (biz: Business): boolean => {
  const openDays = biz.open_days || [];
  if (openDays.length !== 7) return false;
  const openTime = biz.open_time || "09:00:00";
  const closeTime = biz.close_time || "17:00:00";
  return openTime === "00:00:00" && (closeTime === "23:59:00" || closeTime === "00:00:00" || closeTime === "23:59:59");
};

const isBusinessOpen = (biz: Business): boolean => {
  if (is24Hour(biz)) return true;
  const now = new Date();
  const days = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const currentDay = days[now.getDay()];
  const openDays = biz.open_days || ["monday", "tuesday", "wednesday", "thursday", "friday"];
  if (!openDays.includes(currentDay)) return false;
  const openTime = biz.open_time || "09:00:00";
  const closeTime = biz.close_time || "17:00:00";
  const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:00`;
  return currentTime >= openTime && currentTime < closeTime;
};

const getStatusColor = (biz: Business): string => {
  if (biz.type === "insurance_provider") return "#8B5CF6";
  if (!biz.subscription_active) return "#94A3B8";
  if (is24Hour(biz)) return "#EC4899";
  return isBusinessOpen(biz) ? "#22C55E" : "#EF4444";
};

const formatAddress = (biz: Business) => {
  const parts = [biz.street_address, biz.city, biz.state, biz.zip_code].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : null;
};

const DiscoverPage = () => {
  const { role, user } = useAuth();
  const isAdmin = role === "admin";
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [reviewStats, setReviewStats] = useState<Record<string, { avg: number; count: number }>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showLegend, setShowLegend] = useState(true);
  const [activeFilters, setActiveFilters] = useState<ServiceFilter[]>(defaultActiveFilters);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [searchRadius, setSearchRadius] = useState(100);
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const displayLayerRef = useRef<L.LayerGroup | null>(null);
  const allMarkersRef = useRef<L.Marker[]>([]);

  // Get user location
  useEffect(() => {
    navigator.geolocation?.getCurrentPosition(
      (pos) => setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {} // silently fail
    );
  }, []);

  // Load user's search radius preference
  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("search_radius_miles").eq("user_id", user.id).single().then(({ data }) => {
      if (data?.search_radius_miles) setSearchRadius(data.search_radius_miles);
    });
  }, [user]);

  useEffect(() => {
    const fetchBusinesses = async () => {
      const [bizRes, reviewsRes] = await Promise.all([
        supabase.from("businesses").select("*").order("created_at", { ascending: false }),
        supabase.from("reviews").select("business_id, rating"),
      ]);
      setBusinesses((bizRes.data as Business[]) || []);
      const stats: Record<string, { avg: number; count: number }> = {};
      (reviewsRes.data || []).forEach((r: any) => {
        if (!stats[r.business_id]) stats[r.business_id] = { avg: 0, count: 0 };
        stats[r.business_id].count++;
        stats[r.business_id].avg += r.rating;
      });
      Object.keys(stats).forEach((k) => { stats[k].avg = stats[k].avg / stats[k].count; });
      setReviewStats(stats);
      setLoading(false);
    };
    fetchBusinesses();
  }, []);

  // Unlisted businesses are shown to administrators only.
  const discoverableBusinesses = businesses.filter((b) => (isAdmin || b.visible_on_map) && normalizeBusinessType(b.type) !== null);

  const searchScopedBusinesses = discoverableBusinesses.filter((b) => {
    const searchQuery = search.toLowerCase();
    const matchesSearch =
      b.name.toLowerCase().includes(searchQuery) ||
      b.type.toLowerCase().includes(searchQuery) ||
      getBusinessTypeLabel(b.type).toLowerCase().includes(searchQuery);

    if (!matchesSearch) return false;

    // Skip radius filtering for national businesses (insurance, auto parts chains)
    const skipRadius = ["insurance_provider", "auto_parts_new", "auto_parts_used"].includes(b.type);
    if (!skipRadius && userLocation && b.location_lat && b.location_lng) {
      const dist = haversineDistance(userLocation.lat, userLocation.lng, b.location_lat, b.location_lng);
      if (dist > searchRadius) return false;
    }

    return true;
  });

  const filtered = searchScopedBusinesses.filter((b) => {
    const normalizedType = normalizeBusinessType(b.type);
    return normalizedType ? activeFilters.includes(normalizedType) : false;
  });

  const toggleFilter = (filter: ServiceFilter) => {
    setActiveFilters((current) =>
      current.includes(filter)
        ? current.filter((value) => value !== filter)
        : [...current, filter],
    );
  };

  const toggleAllServices = () => {
    if (activeFilters.length === defaultActiveFilters.length) {
      setActiveFilters([]);
    } else {
      setActiveFilters([...defaultActiveFilters]);
    }
  };

  const toggleSubscription = async (bizId: string) => {
    const biz = businesses.find((b) => b.id === bizId);
    if (!biz) return;
    const newVal = !biz.subscription_active;
    const { error } = await supabase.from("businesses").update({ subscription_active: newVal }).eq("id", bizId);
    if (error) { toast.error(error.message); return; }
    setBusinesses((prev) => prev.map((b) => b.id === bizId ? { ...b, subscription_active: newVal, visible_on_map: newVal || ["parts_store", "auto_parts_new", "auto_parts_used", "insurance_provider"].includes(b.type) } : b));
    toast.success(newVal ? "Business now visible on map" : "Business hidden from map");
  };

  const updateClusters = useRef<() => void>();

  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;
    const map = L.map(mapRef.current, { center: [39.8283, -98.5795], zoom: 4, zoomControl: false });
    L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>',
      maxZoom: 19,
    }).addTo(map);
    L.control.zoom({ position: "topright" }).addTo(map);
    displayLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    map.on('zoomend moveend', () => {
      updateClusters.current?.();
    });

    return () => { map.remove(); mapInstanceRef.current = null; };
  }, []);

  const initialFitDoneRef = useRef(false);

  useEffect(() => {
    if (!displayLayerRef.current || !mapInstanceRef.current) return;
    const map = mapInstanceRef.current;
    const withCoords = filtered.filter((b) => b.location_lat && b.location_lng);

    // Build markers for all filtered businesses
    const markers: L.Marker[] = withCoords.map((biz) => {
      const dotColor = getStatusColor(biz);
      const icon = L.divIcon({
        className: "",
        html: `<div style="width:14px;height:14px;border-radius:50%;background:${dotColor};border:2px solid #0F172A;box-shadow:0 0 8px ${dotColor}80;"></div>`,
        iconSize: [14, 14],
        iconAnchor: [7, 7],
      });
      const marker = L.marker([biz.location_lat!, biz.location_lng!], { icon, title: biz.name, alt: biz.name });

      marker.bindTooltip(textLabel(biz.name), {
        permanent: true, direction: "top", offset: [0, -10], className: "dark-tooltip",
      });

      const address = formatAddress(biz);
      const popup = document.createElement("div");
      popup.style.fontFamily = "Inter, sans-serif";
      popup.style.color = "#E2E8F0";

      const name = document.createElement("strong");
      name.textContent = biz.name;
      popup.appendChild(name);
      popup.appendChild(document.createElement("br"));

      const type = document.createElement("span");
      type.style.textTransform = "capitalize";
      type.style.fontSize = "12px";
      type.textContent = getBusinessTypeLabel(biz.type);
      popup.appendChild(type);

      if (address) {
        popup.appendChild(document.createElement("br"));
        const addressLine = document.createElement("a");
        addressLine.href = formatDirectionsHref(address);
        addressLine.target = "_blank";
        addressLine.rel = "noopener noreferrer";
        addressLine.setAttribute("aria-label", `Directions to ${biz.name}: ${address}`);
        addressLine.style.color = "#0EA5E9";
        addressLine.addEventListener("click", (event) => event.stopPropagation());
        addressLine.style.fontSize = "11px";
        addressLine.textContent = `📍 ${address}`;
        popup.appendChild(addressLine);
      }

      if (biz.phone) {
        const phoneHref = formatPhoneHref(biz.phone);
        popup.appendChild(document.createElement("br"));
        const phoneLink = document.createElement("a");
        phoneLink.href = phoneHref;
        phoneLink.target = "_top";
        phoneLink.rel = "noopener noreferrer";
        phoneLink.style.fontSize = "11px";
        phoneLink.style.color = "#0EA5E9";
        phoneLink.textContent = `📞 ${biz.phone}`;
        phoneLink.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          openExternalProtocol(phoneHref);
        });
        popup.appendChild(phoneLink);
      }

      if (biz.subscription_active) {
        popup.appendChild(document.createElement("br"));
        const premium = document.createElement("span");
        premium.style.color = "#22C55E";
        premium.style.fontSize = "11px";
        premium.textContent = "★ Premium";
        popup.appendChild(premium);
      }

      marker.bindPopup(popup, { className: "dark-popup" });
      return marker;
    });

    allMarkersRef.current = markers;

    // Custom clustering: grid-based with 10/11 threshold
    const renderClusters = () => {
      const layer = displayLayerRef.current!;
      layer.clearLayers();
      const zoom = map.getZoom();
      const gridSize = 60; // pixels
      const grid: Record<string, L.Marker[]> = {};

      markers.forEach((m) => {
        const point = map.project(m.getLatLng(), zoom);
        const key = `${Math.floor(point.x / gridSize)}_${Math.floor(point.y / gridSize)}`;
        if (!grid[key]) grid[key] = [];
        grid[key].push(m);
      });

      Object.values(grid).forEach((group) => {
        if (group.length <= 10) {
          // Show individual markers
          group.forEach((m) => m.addTo(layer));
        } else {
          // Show cluster icon at group center
          const bounds = L.latLngBounds(group.map((m) => m.getLatLng()));
          const center = bounds.getCenter();
          const count = group.length;
          const clusterIcon = L.divIcon({
            html: `<div style="background:#0EA5E9;color:#fff;border-radius:50%;width:36px;height:36px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;border:2px solid #0F172A;box-shadow:0 0 10px rgba(14,165,233,0.5);">${count}</div>`,
            className: '',
            iconSize: L.point(36, 36),
          });
          const clusterMarker = L.marker(center, { icon: clusterIcon });
          clusterMarker.on('click', () => {
            map.fitBounds(bounds, { padding: [40, 40] });
          });
          clusterMarker.addTo(layer);
        }
      });
    };

    updateClusters.current = renderClusters;
    renderClusters();

    // Only fit bounds on first load, not on filter toggles
    if (!initialFitDoneRef.current && withCoords.length > 0) {
      const bounds = L.latLngBounds(withCoords.map((b) => [b.location_lat!, b.location_lng!] as [number, number]));
      mapInstanceRef.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 });
      initialFitDoneRef.current = true;
    }
  }, [filtered]);

  const allFiltersActive = activeFilters.length === defaultActiveFilters.length;

  return (
    <div className="min-h-full flex flex-col">
      <div className="flex-1 p-4 md:p-6">
        <BackButton />
        <div className="flex items-center justify-between mb-6">
          <div className="text-center flex-1">
            <h1 className="text-2xl font-heading font-bold text-foreground md:text-3xl">Discover Services</h1>
            <p className="text-sm text-muted-foreground">Find automotive services near you</p>
          </div>
          <Link to="/register-business" className="flex items-center gap-1.5 rounded-lg bg-gradient-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90">
            <Plus className="h-3.5 w-3.5" /> Register
          </Link>
        </div>

        {/* Overlay tabs */}
        <div className="flex gap-2 mb-4 overflow-x-auto pb-1">
          <button
            onClick={toggleAllServices}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
              allFiltersActive
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            All Svc
          </button>
          {serviceFilters.map((filter) => {
            const Icon = filter.icon;
            const isActive = activeFilters.includes(filter.key);
            const count = searchScopedBusinesses.filter((business) => normalizeBusinessType(business.type) === filter.key).length;

            return (
              <button
                key={filter.key}
                onClick={() => toggleFilter(filter.key)}
                className={`shrink-0 flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {filter.label}
                <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  isActive ? "bg-primary-foreground/15 text-primary-foreground" : "bg-muted"
                }`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex gap-3 mb-6">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or type..." className="w-full rounded-lg border border-border bg-secondary pl-10 pr-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none" />
          </div>
          <button className="flex items-center gap-2 rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground hover:bg-muted">
            <Filter className="h-4 w-4" /> Filter
          </button>
        </div>

        {/* Map container */}
        <div className="relative mb-6">
          <div ref={mapRef} className="relative h-64 overflow-hidden rounded-xl border border-border md:h-80 z-0" />

          <AnimatePresence>
            {showLegend && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="absolute top-3 left-3 z-[1000] rounded-xl border border-border bg-card/95 backdrop-blur-sm p-3 shadow-card max-w-[220px]"
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-1.5">
                    <Info className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="text-[11px] font-semibold text-foreground">Pinch to zoom</span>
                  </div>
                  <button onClick={() => setShowLegend(false)} className="text-muted-foreground hover:text-foreground">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: "#22C55E" }} />
                    <span className="text-[10px] text-muted-foreground">Open</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: "#EF4444" }} />
                    <span className="text-[10px] text-muted-foreground">Closed</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: "#EC4899" }} />
                    <span className="text-[10px] text-muted-foreground">Open 24 Hours</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: "#8B5CF6" }} />
                    <span className="text-[10px] text-muted-foreground">Insurance Provider</span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="space-y-3">
          {loading ? (
            <div className="flex justify-center py-8"><div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>
          ) : filtered.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground py-8">
              No businesses found. {businesses.length === 0 ? "Businesses with active subscriptions will appear here." : "Try a different search."}
            </p>
          ) : (
            filtered.map((biz) => (
              <DiscoverBusinessCard key={biz.id} biz={biz} isAdmin={isAdmin} toggleSubscription={toggleSubscription} formatAddress={formatAddress} getStatusColor={getStatusColor} isBusinessOpen={isBusinessOpen} is24Hour={is24Hour} avgRating={reviewStats[biz.id]?.avg || 0} reviewCount={reviewStats[biz.id]?.count || 0} />
            ))
          )}
        </div>

        <style>{`
          .dark-popup .leaflet-popup-content-wrapper { background: #1E293B; border: 1px solid #334155; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.4); }
          .dark-popup .leaflet-popup-tip { background: #1E293B; border: 1px solid #334155; }
          .dark-popup .leaflet-popup-content { margin: 10px 14px; color: #E2E8F0; }
          .dark-tooltip { background: #0F172A !important; border: 1px solid #0EA5E9 !important; border-radius: 6px !important; color: #E2E8F0 !important; font-family: 'Rajdhani', sans-serif !important; font-weight: 600 !important; font-size: 11px !important; padding: 2px 8px !important; box-shadow: 0 2px 8px rgba(14,165,233,0.3) !important; }
          .dark-tooltip::before { border-top-color: #0EA5E9 !important; }
          .leaflet-control-zoom a { background: #1E293B !important; color: #E2E8F0 !important; border-color: #334155 !important; }
          .marker-cluster-small, .marker-cluster-medium, .marker-cluster-large { background: transparent !important; }
          .marker-cluster-small div, .marker-cluster-medium div, .marker-cluster-large div { background: transparent !important; }
        `}</style>
      </div>
      <Footer />
    </div>
  );
};

export default DiscoverPage;
