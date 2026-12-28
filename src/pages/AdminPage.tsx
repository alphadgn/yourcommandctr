import { useEffect, useState } from "react";
import { Users, Gavel, Shield, CreditCard, AlertTriangle, CheckCircle, XCircle, Wrench, Activity, UserCog, Building2, MapPin, ToggleLeft, ToggleRight } from "lucide-react";
import { StatCard } from "@/components/shared/StatCard";
import { RoleBadge } from "@/components/shared/RoleBadge";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Navigate, Link } from "@/lib/router-compat";
import type { Tables, Enums } from "@/integrations/supabase/types";
import { BackButton } from "@/components/layout/BackButton";
import Footer from "@/components/layout/Footer";
import { isShownToCustomers } from "@/lib/mapPins";
import { ReportsPanel } from "@/components/admin/ReportsPanel";

interface UserWithRole {
  user_id: string;
  name: string | null;
  role: Enums<"app_role">;
}

const AdminPage = () => {
  const { role, loading: authLoading } = useAuth();
  const [tab, setTab] = useState<"overview" | "reports" | "users" | "businesses" | "security">("overview");
  const [showFixModal, setShowFixModal] = useState<number | null>(null);
  const [users, setUsers] = useState<UserWithRole[]>([]);
  const [auctions, setAuctions] = useState<Tables<"auctions">[]>([]);
  const [businesses, setBusinesses] = useState<Tables<"businesses">[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (role !== "admin") return;
    const fetchData = async () => {
      const [profilesRes, rolesRes, auctionsRes, bizRes] = await Promise.all([
        supabase.from("profiles").select("user_id, name"),
        supabase.from("user_roles").select("user_id, role"),
        supabase.from("auctions").select("*").order("created_at", { ascending: false }),
        supabase.from("businesses").select("*").order("created_at", { ascending: false }),
      ]);

      const profiles = profilesRes.data || [];
      const roles = rolesRes.data || [];
      const merged: UserWithRole[] = profiles.map((p) => {
        const r = roles.find((r) => r.user_id === p.user_id);
        return { user_id: p.user_id, name: p.name, role: r?.role || "customer" };
      });
      setUsers(merged);
      setAuctions(auctionsRes.data || []);
      setBusinesses(bizRes.data || []);
      setLoading(false);
    };
    fetchData();
  }, [role]);

  if (authLoading) {
    return (
      <div className="flex items-center justify-center min-h-full">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (role !== "admin") {
    return <Navigate to="/" replace />;
  }

  const activeAuctions = auctions.filter((a) => a.status === "live" || a.status === "upcoming").length;
  const premiumBiz = businesses.filter((b) => b.subscription_active).length;

  const mockVulnerabilities = [
    { id: 1, name: "Outdated dependency: lodash", severity: "high", desc: "Prototype pollution vulnerability in lodash <4.17.21", fix: "Update lodash to 4.17.21+", status: "open" },
    { id: 2, name: "Missing rate limiting on /auth/login", severity: "medium", desc: "No rate limiting could allow brute force attacks", fix: "Add rate limiting middleware", status: "open" },
    { id: 3, name: "XSS in message rendering", severity: "high", desc: "User content not sanitized before rendering", fix: "Add DOMPurify sanitization", status: "fixed" },
  ];

  return (
    <div className="min-h-full flex flex-col">
      <div className="flex-1 p-4 md:p-6">
        <BackButton />
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-heading font-bold text-foreground md:text-3xl">
              <Shield className="inline h-7 w-7 text-badge-admin mr-2" />
              Admin Dashboard
            </h1>
            <p className="text-sm text-muted-foreground">Full system control</p>
          </div>
          <Link
            to="/admin/users"
            className="flex items-center gap-2 rounded-lg bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
          >
            <UserCog className="h-4 w-4" /> Manage Users
          </Link>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-6 overflow-x-auto pb-1">
          {([
            { key: "overview" as const, icon: Activity, label: "Overview" },
            { key: "reports" as const, icon: AlertTriangle, label: "Reports" },
            { key: "users" as const, icon: Users, label: "Users" },
            { key: "businesses" as const, icon: Building2, label: "Businesses" },
            { key: "security" as const, icon: Shield, label: "Security" },
          ]).map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
                tab === t.key ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              <t.icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : (
          <>
            {tab === "overview" && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  <StatCard icon={Users} label="Total Users" value={String(users.length)} />
                  <StatCard icon={Gavel} label="Active Auctions" value={String(activeAuctions)} />
                  <StatCard icon={CreditCard} label="Premium Biz" value={String(premiumBiz)} />
                  <StatCard icon={Shield} label="Businesses" value={String(businesses.length)} />
                </div>
                <div className="rounded-xl border border-border bg-card p-6 shadow-card">
                  <h3 className="font-heading text-lg font-bold text-foreground mb-4">System Status</h3>
                  <div className="space-y-3">
                    {[
                      { label: "API Server", status: "operational" },
                      { label: "Database", status: "operational" },
                      { label: "WebSocket", status: "operational" },
                      { label: "CDN", status: "operational" },
                    ].map((item, i) => (
                      <div key={i} className="flex items-center justify-between">
                        <span className="text-sm text-foreground">{item.label}</span>
                        <span className="flex items-center gap-1 text-xs font-medium text-badge-customer">
                          <CheckCircle className="h-3.5 w-3.5" />
                          {item.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === "reports" && <ReportsPanel />}

            {tab === "users" && (
              <div className="rounded-xl border border-border bg-card shadow-card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-secondary">
                        <th className="px-4 py-3 text-left font-medium text-muted-foreground">User</th>
                        <th className="px-4 py-3 text-left font-medium text-muted-foreground">Role</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((user) => (
                        <tr key={user.user_id} className="border-b border-border last:border-0">
                          <td className="px-4 py-3">
                            <p className="font-medium text-foreground">{user.name || "Unnamed"}</p>
                            <p className="text-xs text-muted-foreground">{user.user_id.slice(0, 8)}…</p>
                          </td>
                          <td className="px-4 py-3"><RoleBadge role={user.role} /></td>
                        </tr>
                      ))}
                      {users.length === 0 && (
                        <tr>
                          <td colSpan={2} className="px-4 py-8 text-center text-sm text-muted-foreground">No users found</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === "businesses" && (
              <div className="rounded-xl border border-border bg-card shadow-card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-secondary">
                        <th className="px-4 py-3 text-left font-medium text-muted-foreground">Business</th>
                        <th className="px-4 py-3 text-left font-medium text-muted-foreground">Type</th>
                        <th className="px-4 py-3 text-left font-medium text-muted-foreground">Map</th>
                        <th className="px-4 py-3 text-left font-medium text-muted-foreground">Subscription</th>
                      </tr>
                    </thead>
                    <tbody>
                      {businesses.map((biz) => (
                        <tr key={biz.id} className="border-b border-border last:border-0">
                          <td className="px-4 py-3">
                            <p className="font-medium text-foreground">{biz.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {[biz.street_address, biz.city, biz.state].filter(Boolean).join(", ") || "No address"}
                            </p>
                          </td>
                          <td className="px-4 py-3 capitalize text-muted-foreground">{biz.type.replace("_", " ")}</td>
                          <td className="px-4 py-3">
                            <span className={`text-xs font-medium ${isShownToCustomers(biz) ? "text-badge-customer" : "text-muted-foreground"}`}>
                              {isShownToCustomers(biz) ? "Visible" : "Hidden"}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              onClick={async () => {
                                const newVal = !biz.subscription_active;
                                const { error } = await supabase.from("businesses").update({ subscription_active: newVal }).eq("id", biz.id);
                                if (error) { toast.error(error.message); return; }
                                setBusinesses((prev) => prev.map((b) => b.id === biz.id ? { ...b, subscription_active: newVal, visible_on_map: newVal || ["parts_store", "auto_parts_new", "auto_parts_used", "insurance_provider"].includes(b.type) } : b));
                                toast.success(newVal ? "Subscription activated (trial)" : "Subscription deactivated");
                              }}
                              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                                biz.subscription_active
                                  ? "bg-badge-customer/15 text-badge-customer hover:bg-badge-customer/25"
                                  : "bg-secondary text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {biz.subscription_active ? <ToggleRight className="h-3.5 w-3.5" /> : <ToggleLeft className="h-3.5 w-3.5" />}
                              {biz.subscription_active ? "Active" : "Inactive"}
                            </button>
                          </td>
                        </tr>
                      ))}
                      {businesses.length === 0 && (
                        <tr>
                          <td colSpan={4} className="px-4 py-8 text-center text-sm text-muted-foreground">No businesses registered</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === "security" && (
              <div className="space-y-4">
                <div className="rounded-xl border border-border bg-card p-4 shadow-card">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-heading text-lg font-bold text-foreground">Security Scanner</h3>
                    <div className="text-xs text-muted-foreground">Next scan in 6h</div>
                  </div>
                  <button className="rounded-lg bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
                    Run Scan Now
                  </button>
                </div>

                <div className="space-y-3">
                  {mockVulnerabilities.map((vuln) => (
                    <div
                      key={vuln.id}
                      className={`rounded-xl border p-4 ${
                        vuln.status === "fixed"
                          ? "border-badge-customer/20 bg-badge-customer/5"
                          : vuln.severity === "high"
                          ? "border-destructive/30 bg-destructive/5"
                          : "border-accent/30 bg-accent/5"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            {vuln.status === "fixed" ? (
                              <CheckCircle className="h-4 w-4 text-badge-customer" />
                            ) : (
                              <AlertTriangle className={`h-4 w-4 ${vuln.severity === "high" ? "text-destructive" : "text-accent"}`} />
                            )}
                            <span className="text-sm font-semibold text-foreground">{vuln.name}</span>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              vuln.severity === "high" ? "bg-destructive/20 text-destructive" : "bg-accent/20 text-accent"
                            }`}>
                              {vuln.severity}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">{vuln.desc}</p>
                          <p className="mt-1 text-xs text-foreground/70">Fix: {vuln.fix}</p>
                        </div>
                        {vuln.status !== "fixed" && (
                          <button
                            onClick={() => setShowFixModal(vuln.id)}
                            className="shrink-0 flex items-center gap-1 rounded-lg bg-gradient-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
                          >
                            <Wrench className="h-3 w-3" /> Fix
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {showFixModal && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-surface-overlay/80">
                    <div className="mx-4 w-full max-w-sm rounded-xl border border-border bg-card p-6 shadow-card">
                      <h3 className="font-heading text-lg font-bold text-foreground">Confirm Fix</h3>
                      <p className="mt-2 text-sm text-muted-foreground">
                        Are you sure you want to fix this vulnerability? This will apply automated patches.
                      </p>
                      <div className="mt-4 flex gap-3 justify-end">
                        <button onClick={() => setShowFixModal(null)} className="rounded-lg bg-secondary px-4 py-2 text-sm text-foreground hover:bg-muted">Cancel</button>
                        <button onClick={() => setShowFixModal(null)} className="rounded-lg bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">Apply Fix</button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default AdminPage;
