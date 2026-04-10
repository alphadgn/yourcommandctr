import { useAuth } from "@/hooks/useAuth";
import { useSubscription } from "@/hooks/useSubscription";
import { User, Mail, Phone, MapPin, CreditCard, Shield, LogOut, CheckCircle, RefreshCw, ExternalLink } from "lucide-react";
import { RoleBadge } from "@/components/shared/RoleBadge";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useState } from "react";
import { BackButton } from "@/components/layout/BackButton";
import Footer from "@/components/layout/Footer";

const ProfilePage = () => {
  const { user, profile, role, signOut } = useAuth();
  const { subscribed, subscriptionEnd, loading: subLoading, startCheckout, openPortal, checkSubscription } = useSubscription();
  const navigate = useNavigate();
  const [checkoutLoading, setCheckoutLoading] = useState(false);

  const isAdmin = role === "admin";

  const handleSignOut = async () => {
    await signOut();
    toast.success("Signed out");
    navigate("/auth");
  };

  const handleUpgrade = async () => {
    setCheckoutLoading(true);
    try {
      await startCheckout();
    } catch (err: any) {
      toast.error(err.message || "Failed to start checkout");
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleManage = async () => {
    try {
      await openPortal();
    } catch (err: any) {
      toast.error(err.message || "Failed to open subscription portal");
    }
  };

  if (!user) return null;

  return (
    <div className="min-h-full flex flex-col">
      <div className="flex-1 p-4 md:p-6">
        <BackButton />
        <h1 className="text-2xl font-heading font-bold text-foreground md:text-3xl mb-6">Profile</h1>

        <div className="max-w-2xl space-y-6">
          <div className="flex items-center gap-4 rounded-xl border border-border bg-card p-6 shadow-card">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-primary text-2xl font-bold text-primary-foreground">
              {(profile?.name || user.email || "?").charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-heading text-xl font-bold text-foreground">{profile?.name || "User"}</h2>
                {role && <RoleBadge role={role} size="lg" />}
              </div>
              <p className="text-sm text-muted-foreground">{user.email}</p>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-6 shadow-card space-y-4">
            <h3 className="font-heading text-lg font-bold text-foreground">Account Details</h3>
            {[
              { icon: Mail, label: "Email", value: user.email },
              { icon: Phone, label: "Phone", value: profile?.business_name || "Not set" },
              { icon: MapPin, label: "Location", value: "Not set" },
            ].map((item, i) => (
              <div key={i} className="flex items-center gap-3">
                <item.icon className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm text-muted-foreground w-20">{item.label}</span>
                <span className="text-sm text-foreground">{item.value}</span>
              </div>
            ))}
          </div>

          {/* Subscription - Admin gets full access badge, others see subscription */}
          <div className={`rounded-xl border bg-card p-6 shadow-card ${isAdmin ? "border-badge-admin/40" : subscribed ? "border-badge-customer/40" : "border-border"}`}>
            <div className="flex items-center gap-3 mb-4">
              <CreditCard className="h-5 w-5 text-primary" />
              <h3 className="font-heading text-lg font-bold text-foreground">Subscription</h3>
              {!isAdmin && (
                <button
                  onClick={checkSubscription}
                  className="ml-auto text-muted-foreground hover:text-foreground"
                  title="Refresh subscription status"
                >
                  <RefreshCw className={`h-4 w-4 ${subLoading ? "animate-spin" : ""}`} />
                </button>
              )}
            </div>
            <div className="rounded-lg bg-secondary p-4">
              {isAdmin ? (
                <div className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-badge-admin" />
                  <p className="text-sm font-semibold text-foreground">Administrator — Full Access</p>
                  <span className="rounded-full bg-badge-admin/15 px-2 py-0.5 text-[10px] font-bold text-badge-admin">ADMIN</span>
                </div>
              ) : subLoading ? (
                <div className="flex justify-center py-2">
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                </div>
              ) : subscribed ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-4 w-4 text-badge-customer" />
                    <p className="text-sm font-semibold text-foreground">Premium Plan</p>
                    <span className="rounded-full bg-badge-customer/15 px-2 py-0.5 text-[10px] font-bold text-badge-customer">ACTIVE</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Your business is visible on the map. Renews {subscriptionEnd ? new Date(subscriptionEnd).toLocaleDateString() : "soon"}.
                  </p>
                  <button
                    onClick={handleManage}
                    className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-4 py-2 text-sm text-foreground hover:bg-muted"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> Manage Subscription
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-foreground">Free Plan</p>
                    <p className="text-xs text-muted-foreground">Upgrade to get map visibility & premium features</p>
                  </div>
                  <button
                    onClick={handleUpgrade}
                    disabled={checkoutLoading}
                    className="rounded-lg bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                  >
                    {checkoutLoading ? "Loading..." : "$29.99/mo"}
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex gap-3">
            <button className="flex items-center gap-2 rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-muted-foreground hover:text-foreground">
              <Shield className="h-4 w-4" /> Security Settings
            </button>
            <button
              onClick={handleSignOut}
              className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm text-destructive hover:bg-destructive/10"
            >
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
};

export default ProfilePage;
