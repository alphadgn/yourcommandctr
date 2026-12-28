import { useAuth } from "@/hooks/useAuth";
import { useSubscription } from "@/hooks/useSubscription";
import { User, Mail, Phone, MapPin, CreditCard, Shield, LogOut, CheckCircle, RefreshCw, ExternalLink, Building2, Trash2, Camera, Pencil, Search, X } from "lucide-react";
import { RoleBadge } from "@/components/shared/RoleBadge";
import { useNavigate, Link, useSearchParams } from "@/lib/router-compat";
import { toast } from "sonner";
import { useState, useEffect, useRef } from "react";
import { BackButton } from "@/components/layout/BackButton";
import Footer from "@/components/layout/Footer";
import { TwoStepVerificationCard } from "@/components/auth/TwoStepVerificationCard";
import { formatDirectionsHref, formatPhoneHref, handleExternalProtocolClick } from "@/lib/contactLinks";
import { supabase } from "@/integrations/supabase/client";
import { isShownToCustomers } from "@/lib/mapPins";
import { filterBusinesses } from "@/lib/businessSearch";
import { BlockedMembersCard } from "@/components/safety/BlockedMembersCard";
import { DeleteAccountCard } from "@/components/account/DeleteAccountCard";

interface BusinessRow {
  id: string;
  name: string;
  type: string;
  description: string | null;
  phone: string | null;
  street_address: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  location_lat: number | null;
  location_lng: number | null;
  location_source: string | null;
  subscription_active: boolean;
  visible_on_map: boolean;
  owner_id: string;
  created_at: string;
  updated_at: string;
}

const ProfilePage = () => {
  const { user, profile, role, signOut } = useAuth();
  const { subscribed, subscriptionEnd, loading: subLoading, startCheckout, openPortal, checkSubscription } = useSubscription();
  const navigate = useNavigate();
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [businesses, setBusinesses] = useState<BusinessRow[]>([]);
  const [bizLoading, setBizLoading] = useState(true);

  const [editingProfile, setEditingProfile] = useState(false);
  const [editName, setEditName] = useState("");
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Account details editing
  const [editingDetails, setEditingDetails] = useState(false);
  const [editPhone, setEditPhone] = useState("");
  const [savingDetails, setSavingDetails] = useState(false);
  const [searchRadius, setSearchRadius] = useState(100);
  const [savingRadius, setSavingRadius] = useState(false);

  const isAdmin = role === "admin";
  const [searchParams, setSearchParams] = useSearchParams();
  const businessQuery = isAdmin ? searchParams.get("business") ?? "" : "";
  const shownBusinesses = filterBusinesses(businesses, businessQuery);
  const businessListRef = useRef<HTMLDivElement>(null);
  const setBusinessQuery = (value: string) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set("business", value);
      else next.delete("business");
      return next;
    }, { replace: true });
    if (businessListRef.current) businessListRef.current.scrollTop = 0;
  };

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const fetchBusinesses = async () => {
      // Read every page, so search covers all permitted rows and not one capped response.
      const rows: BusinessRow[] = [];
      for (;;) {
        let query = supabase.from("businesses").select("*");
        if (!isAdmin) {
          query = query.eq("owner_id", user.id);
        }
        const { data, error } = await query
          .order("created_at", { ascending: false })
          .order("id")
          .range(rows.length, rows.length + 999);
        if (error) { toast.error("Could not load businesses"); break; }
        if (!data?.length) break;
        rows.push(...(data as BusinessRow[]));
      }
      if (cancelled) return;
      setBusinesses(rows);
      setBizLoading(false);
    };
    fetchBusinesses();
    return () => { cancelled = true; };
  }, [user, isAdmin]);

  useEffect(() => {
    if (profile?.name) setEditName(profile.name);
    if (profile?.phone) setEditPhone(profile.phone);
  }, [profile]);

  // Load search radius
  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("search_radius_miles").eq("user_id", user.id).single().then(({ data }) => {
      if (data?.search_radius_miles) setSearchRadius(data.search_radius_miles);
    });
  }, [user]);

  const handleSaveRadius = async () => {
    if (!user) return;
    setSavingRadius(true);
    const { error } = await supabase.from("profiles").update({ search_radius_miles: searchRadius }).eq("user_id", user.id);
    setSavingRadius(false);
    if (error) { toast.error(error.message); } else { toast.success("Search radius updated"); }
  };

  const handleSignOut = async () => {
    await signOut();
    toast.success("Signed out");
    navigate("/auth");
  };

  const handleUpgrade = async () => {
    setCheckoutLoading(true);
    try { await startCheckout(); } catch (err: any) { toast.error(err.message || "Failed to start checkout"); } finally { setCheckoutLoading(false); }
  };

  const handleManage = async () => {
    try { await openPortal(); } catch (err: any) { toast.error(err.message || "Failed to open subscription portal"); }
  };

  const handleDeleteBusiness = async (id: string) => {
    if (!confirm("Delete this business?")) return;
    const { error } = await supabase.from("businesses").delete().eq("id", id);
    if (error) { toast.error(error.message); } else { setBusinesses((prev) => prev.filter((b) => b.id !== id)); toast.success("Business deleted"); }
  };

  const handleSaveProfile = async () => {
    if (!user) return;
    setSavingProfile(true);
    const { error } = await supabase.from("profiles").update({ name: editName.trim() || null }).eq("user_id", user.id);
    setSavingProfile(false);
    if (error) { toast.error(error.message); } else { toast.success("Profile updated"); setEditingProfile(false); window.location.reload(); }
  };

  const handleSaveDetails = async () => {
    if (!user) return;
    setSavingDetails(true);
    const { error } = await supabase.from("profiles").update({ phone: editPhone.trim() || null }).eq("user_id", user.id);
    setSavingDetails(false);
    if (error) { toast.error(error.message); } else { toast.success("Account details updated"); setEditingDetails(false); window.location.reload(); }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setAvatarUploading(true);
    const fileExt = file.name.split(".").pop();
    const filePath = `${user.id}/avatar.${fileExt}`;
    const { error: uploadError } = await supabase.storage.from("avatars").upload(filePath, file, { upsert: true });
    if (uploadError) { toast.error("Failed to upload avatar: " + uploadError.message); setAvatarUploading(false); return; }
    const { data: urlData } = supabase.storage.from("avatars").getPublicUrl(filePath);
    const avatarUrl = urlData.publicUrl + "?t=" + Date.now();
    const { error: updateError } = await supabase.from("profiles").update({ avatar_url: avatarUrl }).eq("user_id", user.id);
    setAvatarUploading(false);
    if (updateError) { toast.error(updateError.message); } else { toast.success("Avatar updated"); window.location.reload(); }
  };

  const formatAddress = (biz: BusinessRow) => {
    const parts = [biz.street_address, biz.city, biz.state, biz.zip_code].filter(Boolean);
    return parts.length > 0 ? parts.join(", ") : null;
  };

  const displayPhone = profile?.phone || null;
  const displayAddress = (() => {
    const ownBiz = [...businesses]
      .filter((b) => b.owner_id === user?.id)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    const primary = ownBiz.find((biz) => Boolean(formatAddress(biz)));
    return primary ? formatAddress(primary) : null;
  })();

  if (!user) return null;

  return (
    <div className="min-h-full flex flex-col">
      <div className="flex-1 p-4 md:p-6">
        <BackButton />
        <h1 className="text-2xl font-heading font-bold text-foreground md:text-3xl mb-6 text-center">Profile</h1>

        <div className="max-w-2xl mx-auto space-y-6">
          {/* Avatar & Name */}
          <div className="flex flex-col items-center gap-4 rounded-xl border border-border bg-card p-6 shadow-card">
            <div className="relative">
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt="Avatar" className="h-16 w-16 rounded-full object-cover border-2 border-primary" />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-primary text-2xl font-bold text-primary-foreground">
                  {(profile?.name || user.email || "?").charAt(0).toUpperCase()}
                </div>
              )}
              <label className="absolute -bottom-1 -right-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground hover:opacity-80">
                <Camera className="h-3 w-3" />
                <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} disabled={avatarUploading} />
              </label>
            </div>
            <div className="text-center">
              <div className="flex items-center justify-center gap-2">
                {editingProfile ? (
                  <div className="flex items-center gap-2">
                    <input value={editName} onChange={(e) => setEditName(e.target.value)} className="rounded-lg border border-border bg-secondary px-3 py-1 text-sm text-foreground focus:border-primary focus:outline-hidden" />
                    <button onClick={handleSaveProfile} disabled={savingProfile} className="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">{savingProfile ? "..." : "Save"}</button>
                    <button onClick={() => setEditingProfile(false)} className="text-xs text-muted-foreground hover:text-foreground">Cancel</button>
                  </div>
                ) : (
                  <>
                    <h2 className="font-heading text-xl font-bold text-foreground">{profile?.name || "User"}</h2>
                    <button onClick={() => setEditingProfile(true)} className="text-muted-foreground hover:text-foreground"><Pencil className="h-3.5 w-3.5" /></button>
                  </>
                )}
                {role && !editingProfile && <RoleBadge role={role} size="lg" />}
              </div>
              <p className="text-sm text-muted-foreground">{user.email}</p>
              {avatarUploading && <p className="text-xs text-primary animate-pulse mt-1">Uploading avatar...</p>}
            </div>
          </div>

          {/* Account Details */}
          <div className="rounded-xl border border-border bg-card p-6 shadow-card space-y-4">
            <div className="flex items-center justify-center gap-2">
              <h3 className="font-heading text-lg font-bold text-foreground text-center">Account Details</h3>
              <button onClick={() => setEditingDetails(!editingDetails)} className="text-muted-foreground hover:text-foreground">
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
            {editingDetails ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground w-20 shrink-0">Email</span>
                  <span className="text-sm text-foreground break-all">{user.email}</span>
                </div>
                <div className="flex items-center gap-3">
                  <Phone className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground w-20 shrink-0">Phone</span>
                  <input value={editPhone} onChange={(e) => setEditPhone(e.target.value)} placeholder="Enter phone" className="flex-1 rounded-lg border border-border bg-secondary px-3 py-1 text-sm text-foreground focus:border-primary focus:outline-hidden" />
                </div>
                <div className="flex items-center gap-3">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground w-20 shrink-0">Location</span>
                  <span className="text-sm text-foreground break-all">{displayAddress || "Not set"}</span>
                </div>
                <div className="flex justify-center gap-2 mt-2">
                  <button onClick={handleSaveDetails} disabled={savingDetails} className="rounded-lg bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">{savingDetails ? "Saving..." : "Save"}</button>
                  <button onClick={() => setEditingDetails(false)} className="text-xs text-muted-foreground hover:text-foreground">Cancel</button>
                </div>
              </div>
            ) : (
              <>
                {[
                  { icon: Mail, label: "Email", value: user.email },
                  { icon: Phone, label: "Phone", value: (() => {
                    return displayPhone ? (
                      <a
                        href={formatPhoneHref(displayPhone)}
                        onClick={(event) => handleExternalProtocolClick(event, formatPhoneHref(displayPhone))}
                        target="_top"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline"
                      >
                        {displayPhone}
                      </a>
                    ) : "Not set";
                  })() },
                  { icon: MapPin, label: "Location", value: displayAddress || "Not set" },
                ].map((item, i) => (
                  <div key={i} className="flex items-center gap-3 justify-center">
                    <item.icon className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground w-20 shrink-0">{item.label}</span>
                    <span className="text-sm text-foreground break-all">{item.value}</span>
                  </div>
                ))}
              </>
            )}
          </div>

          {isAdmin && <TwoStepVerificationCard userId={user.id} />}

          {/* My Businesses */}
          <div className="rounded-xl border border-border bg-card p-6 shadow-card">
            <div className="flex flex-wrap items-center justify-center mb-4 gap-2">
              <Building2 className="h-5 w-5 text-primary" />
              <h3 className="font-heading text-lg font-bold text-foreground">{isAdmin ? "All Businesses" : "My Businesses"}</h3>
              {isAdmin && (
                <div className="relative order-last w-full sm:order-none sm:w-auto sm:min-w-0 sm:flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="search"
                    value={businessQuery}
                    onChange={(e) => setBusinessQuery(e.target.value)}
                    aria-label="Search businesses by name, type or address"
                    placeholder="Name, type or address"
                    className="w-full rounded-lg border border-border bg-secondary py-1.5 pl-8 pr-9 text-base text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-hidden sm:text-sm [&::-webkit-search-cancel-button]:hidden"
                  />
                  {businessQuery && (
                    <button type="button" onClick={() => setBusinessQuery("")} aria-label="Clear search" className="absolute right-0 top-0 flex h-full w-9 items-center justify-center text-muted-foreground hover:text-foreground">
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )}
              <Link to="/register-business" className="rounded-lg bg-gradient-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 ml-auto">+ Register</Link>
            </div>

            {isAdmin && !bizLoading && (
              <p role="status" className="mb-2 text-center text-xs text-muted-foreground">
                {businessQuery.trim() ? `${shownBusinesses.length} of ${businesses.length} businesses` : `${businesses.length} businesses`}
              </p>
            )}

            {bizLoading ? (
              <div className="flex justify-center py-4"><div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>
            ) : businesses.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">No businesses registered yet.</p>
            ) : shownBusinesses.length === 0 ? (
              <div className="py-4 text-center">
                <p className="text-sm text-muted-foreground break-words">No businesses match “{businessQuery}”.</p>
                <button type="button" onClick={() => setBusinessQuery("")} className="mt-2 text-sm font-semibold text-primary hover:underline">Show all businesses</button>
              </div>
            ) : (
              <div
                ref={businessListRef}
                className={isAdmin ? "max-h-[min(70dvh,73rem)] space-y-3 overflow-y-auto pr-1" : "space-y-3"}
                {...(isAdmin ? { role: "region", "aria-label": "Business list", tabIndex: 0 } : {})}
              >
                {shownBusinesses.map((biz) => {
                  const address = formatAddress(biz);
                  return (
                    <div key={biz.id} className="flex items-start gap-3 rounded-lg border border-border bg-secondary p-3">
                      <div className="flex-1 min-w-0 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <h4 className="text-sm font-semibold text-foreground truncate">{biz.name}</h4>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${biz.subscription_active ? "bg-badge-customer/15 text-badge-customer" : "bg-secondary text-muted-foreground border border-border"}`}>
                            {biz.subscription_active ? "Active" : "Inactive"}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground capitalize">{biz.type.replace("_", " ")}</p>
                        {address && (
                          <a href={formatDirectionsHref(address)} target="_blank" rel="noopener noreferrer" aria-label={`Directions to ${biz.name}: ${address}`} className="text-xs text-primary hover:underline mt-1 flex items-center justify-center gap-1">
                            <MapPin className="h-3 w-3 shrink-0" /> {address}
                          </a>
                        )}
                        {isShownToCustomers(biz) && (
                          <p className="text-[10px] text-badge-customer mt-0.5">★ Visible on map</p>
                        )}
                      </div>
                      <button onClick={() => handleDeleteBusiness(biz.id)} className="shrink-0 rounded-lg border border-destructive/30 p-2 text-destructive hover:bg-destructive/10" title="Delete business">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Subscription */}
          <div className={`rounded-xl border bg-card p-6 shadow-card ${isAdmin ? "border-badge-admin/40" : subscribed ? "border-badge-customer/40" : "border-border"}`}>
            <div className="flex items-center justify-center gap-3 mb-4">
              <CreditCard className="h-5 w-5 text-primary" />
              <h3 className="font-heading text-lg font-bold text-foreground">Subscription</h3>
              {!isAdmin && (
                <button onClick={checkSubscription} className="ml-auto text-muted-foreground hover:text-foreground" title="Refresh subscription status">
                  <RefreshCw className={`h-4 w-4 ${subLoading ? "animate-spin" : ""}`} />
                </button>
              )}
            </div>
            <div className="rounded-lg bg-secondary p-4 text-center">
              {isAdmin ? (
                <div className="flex items-center justify-center gap-2">
                  <CheckCircle className="h-4 w-4 text-badge-admin" />
                  <p className="text-sm font-semibold text-foreground">Administrator — Full Access</p>
                  <span className="rounded-full bg-badge-admin/15 px-2 py-0.5 text-[10px] font-bold text-badge-admin">ADMIN</span>
                </div>
              ) : subLoading ? (
                <div className="flex justify-center py-2"><div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>
              ) : subscribed ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-center gap-2">
                    <CheckCircle className="h-4 w-4 text-badge-customer" />
                    <p className="text-sm font-semibold text-foreground">Premium Plan</p>
                    <span className="rounded-full bg-badge-customer/15 px-2 py-0.5 text-[10px] font-bold text-badge-customer">ACTIVE</span>
                  </div>
                  <p className="text-xs text-muted-foreground">Your business is visible on the map. Renews {subscriptionEnd ? new Date(subscriptionEnd).toLocaleDateString() : "soon"}.</p>
                  <button onClick={handleManage} className="flex items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-4 py-2 text-sm text-foreground hover:bg-muted mx-auto">
                    <ExternalLink className="h-3.5 w-3.5" /> Manage Subscription
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <p className="text-sm font-semibold text-foreground">Free Plan</p>
                  <p className="text-xs text-muted-foreground">Upgrade to get map visibility & premium features</p>
                  <button onClick={handleUpgrade} disabled={checkoutLoading} className="rounded-lg bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
                    {checkoutLoading ? "Loading..." : "$29.99/mo"}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Search Radius Setting */}
          <div className="rounded-xl border border-border bg-card p-6 shadow-card">
            <h3 className="font-heading text-lg font-bold text-foreground text-center mb-4">Search Preferences</h3>
            <div className="flex flex-col items-center gap-3">
              <label className="text-sm text-muted-foreground">Default search radius: <span className="text-foreground font-semibold">{searchRadius} miles</span></label>
              <input
                type="range"
                min={10}
                max={500}
                step={10}
                value={searchRadius}
                onChange={(e) => setSearchRadius(Number(e.target.value))}
                className="w-full max-w-xs accent-primary"
              />
              <div className="flex justify-between w-full max-w-xs text-[10px] text-muted-foreground">
                <span>10 mi</span>
                <span>250 mi</span>
                <span>500 mi</span>
              </div>
              <button onClick={handleSaveRadius} disabled={savingRadius} className="rounded-lg bg-gradient-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
                {savingRadius ? "Saving..." : "Save Radius"}
              </button>
            </div>
          </div>

          <BlockedMembersCard />

          <div className="flex justify-center gap-3">
            <button className="flex items-center gap-2 rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-muted-foreground hover:text-foreground">
              <Shield className="h-4 w-4" /> Security Settings
            </button>
            <button onClick={handleSignOut} className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm text-destructive hover:bg-destructive/10">
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          </div>

          <DeleteAccountCard />
        </div>
      </div>
      <Footer />
    </div>
  );
};

export default ProfilePage;
