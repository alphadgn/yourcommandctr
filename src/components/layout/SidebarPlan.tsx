import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useSubscription } from "@/hooks/useSubscription";
import { useNavigate } from "@/lib/router-compat";

/** The side menu's plan box: Upgrade shows only without a current subscription. */
export function SidebarPlan({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const { subscribed, loading, known, startCheckout } = useSubscription();
  const navigate = useNavigate();
  const [opening, setOpening] = useState(false);

  const upgrade = async () => {
    if (!user) {
      onClose();
      navigate("/auth");
      return;
    }
    setOpening(true);
    try {
      await startCheckout();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to start checkout");
    } finally {
      setOpening(false);
    }
  };

  const plan = loading ? "Checking…" : !known ? "Status unavailable" : subscribed ? "Premium Plan" : "Free Plan";

  return (
    <div className="border-t border-border p-4">
      <div className="rounded-lg bg-secondary p-3">
        <p className="text-xs font-medium text-muted-foreground">Subscription</p>
        <p className="mt-1 text-sm font-semibold text-foreground">{plan}</p>
        {!loading && known && !subscribed && (
          <button
            type="button"
            onClick={upgrade}
            disabled={opening}
            className="mt-2 w-full rounded-md bg-gradient-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {opening ? "Loading..." : "Upgrade"}
          </button>
        )}
      </div>
    </div>
  );
}
