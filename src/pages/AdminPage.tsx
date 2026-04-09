import { useState } from "react";
import { Users, Gavel, Shield, CreditCard, AlertTriangle, CheckCircle, XCircle, Wrench, TrendingUp, Activity } from "lucide-react";
import { StatCard } from "@/components/shared/StatCard";
import { RoleBadge } from "@/components/shared/RoleBadge";

type Role = "customer" | "broker" | "dealer" | "admin";

const mockUsers = [
  { id: 1, name: "Jake M.", email: "jake@example.com", role: "customer" as Role, status: "active" },
  { id: 2, name: "AutoMax Dealers", email: "info@automax.com", role: "dealer" as Role, status: "active" },
  { id: 3, name: "BrokerTom", email: "tom@broker.com", role: "broker" as Role, status: "active" },
  { id: 4, name: "Suspended User", email: "bad@actor.com", role: "customer" as Role, status: "suspended" },
];

const mockVulnerabilities = [
  { id: 1, name: "Outdated dependency: lodash", severity: "high", desc: "Prototype pollution vulnerability in lodash <4.17.21", fix: "Update lodash to 4.17.21+", status: "open" },
  { id: 2, name: "Missing rate limiting on /auth/login", severity: "medium", desc: "No rate limiting could allow brute force attacks", fix: "Add rate limiting middleware", status: "open" },
  { id: 3, name: "XSS in message rendering", severity: "high", desc: "User content not sanitized before rendering", fix: "Add DOMPurify sanitization", status: "fixed" },
];

const AdminPage = () => {
  const [tab, setTab] = useState<"overview" | "users" | "security">("overview");
  const [showFixModal, setShowFixModal] = useState<number | null>(null);

  return (
    <div className="min-h-full p-4 md:p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-heading font-bold text-foreground md:text-3xl">
          <Shield className="inline h-7 w-7 text-badge-admin mr-2" />
          Admin Dashboard
        </h1>
        <p className="text-sm text-muted-foreground">Full system control</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-1">
        {([
          { key: "overview" as const, icon: Activity, label: "Overview" },
          { key: "users" as const, icon: Users, label: "Users" },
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

      {/* Overview Tab */}
      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard icon={Users} label="Total Users" value="12,483" trend="+234" trendUp />
            <StatCard icon={Gavel} label="Active Auctions" value="24" />
            <StatCard icon={CreditCard} label="Revenue" value="$48.2K" trend="+18%" trendUp />
            <StatCard icon={Shield} label="Security Score" value="94/100" />
          </div>
          <div className="rounded-xl border border-border bg-card p-6 shadow-card">
            <h3 className="font-heading text-lg font-bold text-foreground mb-4">System Status</h3>
            <div className="space-y-3">
              {[
                { label: "API Server", status: "operational" },
                { label: "Database", status: "operational" },
                { label: "WebSocket", status: "operational" },
                { label: "CDN", status: "operational" },
                { label: "Last Security Scan", status: "2h ago" },
              ].map((item, i) => (
                <div key={i} className="flex items-center justify-between">
                  <span className="text-sm text-foreground">{item.label}</span>
                  <span className={`flex items-center gap-1 text-xs font-medium ${
                    item.status === "operational" ? "text-badge-customer" : "text-muted-foreground"
                  }`}>
                    {item.status === "operational" && <CheckCircle className="h-3.5 w-3.5" />}
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Users Tab */}
      {tab === "users" && (
        <div className="rounded-xl border border-border bg-card shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-secondary">
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">User</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Role</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Status</th>
                  <th className="px-4 py-3 text-right font-medium text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody>
                {mockUsers.map((user) => (
                  <tr key={user.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">{user.name}</p>
                      <p className="text-xs text-muted-foreground">{user.email}</p>
                    </td>
                    <td className="px-4 py-3"><RoleBadge role={user.role} /></td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 text-xs font-medium ${
                        user.status === "active" ? "text-badge-customer" : "text-destructive"
                      }`}>
                        {user.status === "active" ? <CheckCircle className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                        {user.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button className="text-xs text-primary hover:underline mr-3">Edit</button>
                      <button className="text-xs text-destructive hover:underline">Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Security Tab */}
      {tab === "security" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-4 shadow-card">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-heading text-lg font-bold text-foreground">Security Scanner</h3>
              <div className="text-xs text-muted-foreground">Next scan in 6h • Runs every 8h</div>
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

          {/* Fix Confirmation Modal */}
          {showFixModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-surface-overlay/80">
              <div className="mx-4 w-full max-w-sm rounded-xl border border-border bg-card p-6 shadow-card">
                <h3 className="font-heading text-lg font-bold text-foreground">Confirm Fix</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  Are you sure you want to fix this vulnerability? This will apply automated patches.
                </p>
                <div className="mt-4 flex gap-3 justify-end">
                  <button
                    onClick={() => setShowFixModal(null)}
                    className="rounded-lg bg-secondary px-4 py-2 text-sm text-foreground hover:bg-muted"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => setShowFixModal(null)}
                    className="rounded-lg bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
                  >
                    Apply Fix
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AdminPage;
