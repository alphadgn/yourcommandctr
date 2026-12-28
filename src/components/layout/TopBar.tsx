import { Menu, Search, LogIn } from "lucide-react";
import { RoleBadge } from "@/components/shared/RoleBadge";
import { useAuth } from "@/hooks/useAuth";
import { Link } from "@/lib/router-compat";
import { NotificationDropdown } from "./NotificationDropdown";
import { ThemeToggle } from "@/components/shared/ThemeToggle";

interface TopBarProps {
  onMenuClick: () => void;
}

export const TopBar = ({ onMenuClick }: TopBarProps) => {
  const { user, profile, role } = useAuth();

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-4 border-b border-border bg-background px-4 md:px-6">
      <button onClick={onMenuClick} className="text-muted-foreground md:hidden">
        <Menu className="h-6 w-6" />
      </button>

      <div className="relative min-w-0 flex-1 max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          placeholder="Search vehicles, dealers, auctions..."
          className="w-full rounded-lg border border-border bg-secondary pl-10 pr-4 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-hidden focus:ring-1 focus:ring-primary"
        />
      </div>

      <div className="flex items-center gap-3 ml-auto">
        <ThemeToggle />
        {user ? (
          <>
            <NotificationDropdown />
            {role && <RoleBadge role={role} />}
            <Link to="/profile">
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={profile?.name || "Avatar"}
                  className="h-8 w-8 rounded-full object-cover border-2 border-primary"
                />
              ) : (
                <div className="h-8 w-8 rounded-full bg-gradient-primary flex items-center justify-center text-xs font-bold text-primary-foreground">
                  {(profile?.name || user.email || "?").charAt(0).toUpperCase()}
                </div>
              )}
            </Link>
          </>
        ) : (
          <Link
            to="/auth"
            className="flex items-center gap-2 rounded-lg bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
          >
            <LogIn className="h-4 w-4" /> Sign In
          </Link>
        )}
      </div>
    </header>
  );
};
