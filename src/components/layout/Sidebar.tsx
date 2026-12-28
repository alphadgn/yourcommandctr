import { NavLink, useLocation } from "@/lib/router-compat";
import { Home, Gavel, MessageSquare, User, Shield, Map, Bell, X, Car, Radio } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";

const navItems = [
  { to: "/", icon: Home, label: "Home", requireAuth: false, adminOnly: false, hostOnly: false },
  { to: "/discover", icon: Map, label: "Discover", requireAuth: false, adminOnly: false, hostOnly: false },
  { to: "/auctions", icon: Gavel, label: "Auctions", requireAuth: false, adminOnly: false, hostOnly: false },
  { to: "/manage-auctions", icon: Radio, label: "Host & Manage", requireAuth: true, adminOnly: false, hostOnly: true },
  { to: "/messages", icon: MessageSquare, label: "Messages", requireAuth: true, adminOnly: false, hostOnly: false },
  { to: "/notifications", icon: Bell, label: "Notifications", requireAuth: true, adminOnly: false, hostOnly: false },
  { to: "/profile", icon: User, label: "Profile", requireAuth: true, adminOnly: false, hostOnly: false },
  { to: "/admin", icon: Shield, label: "Admin", requireAuth: true, adminOnly: true, hostOnly: false },
];

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

export const Sidebar = ({ open, onClose }: SidebarProps) => {
  const location = useLocation();
  const { role, user, canHostAuctions } = useAuth();
  const isAdmin = role === "admin";
  const isAuthenticated = !!user;

  const visibleItems = navItems.filter((item) => {
    if (item.adminOnly && !isAdmin) return false;
    if (item.hostOnly && !canHostAuctions && !isAdmin) return false;
    if (item.requireAuth && !isAuthenticated) return false;
    return true;
  });

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-40 bg-surface-overlay/80 md:hidden" onClick={onClose} />
      )}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col overflow-y-auto border-r border-border bg-background transition-transform duration-300 md:sticky md:top-0 md:h-dvh md:self-start md:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex h-16 items-center gap-3 border-b border-border px-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-primary">
            <Car className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="font-heading text-2xl font-bold tracking-tight text-foreground">
            Auto<span className="text-gradient-primary">Hub</span>
          </span>
          <button onClick={onClose} className="ml-auto text-muted-foreground md:hidden">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {visibleItems.map((item) => {
            const isActive = location.pathname === item.to || (item.to !== "/" && location.pathname.startsWith(item.to));
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onClose}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all",
                  isActive
                    ? "bg-primary/10 text-primary shadow-glow"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                <item.icon className="h-5 w-5" />
                {item.hostOnly && isAdmin ? "Manage Auctions" : item.label}
              </NavLink>
            );
          })}
        </nav>

        {!isAdmin && (
          <div className="border-t border-border p-4">
            <div className="rounded-lg bg-secondary p-3">
              <p className="text-xs font-medium text-muted-foreground">Subscription</p>
              <p className="mt-1 text-sm font-semibold text-foreground">Free Plan</p>
              <button className="mt-2 w-full rounded-md bg-gradient-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90">
                Upgrade
              </button>
            </div>
          </div>
        )}
      </aside>
    </>
  );
};
