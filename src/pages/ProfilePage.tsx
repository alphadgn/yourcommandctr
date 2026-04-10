import { useAuth } from "@/hooks/useAuth";
import { User, Mail, Phone, MapPin, CreditCard, Shield, LogOut } from "lucide-react";
import { RoleBadge } from "@/components/shared/RoleBadge";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

const ProfilePage = () => {
  const { user, profile, role, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    toast.success("Signed out");
    navigate("/auth");
  };

  if (!user) return null;

  return (
    <div className="min-h-full p-4 md:p-6">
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

        <div className="rounded-xl border border-border bg-card p-6 shadow-card">
          <div className="flex items-center gap-3 mb-4">
            <CreditCard className="h-5 w-5 text-primary" />
            <h3 className="font-heading text-lg font-bold text-foreground">Subscription</h3>
          </div>
          <div className="rounded-lg bg-secondary p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-foreground">Free Plan</p>
                <p className="text-xs text-muted-foreground">Basic access to platform features</p>
              </div>
              <button className="rounded-lg bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
                Upgrade
              </button>
            </div>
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
  );
};

export default ProfilePage;
