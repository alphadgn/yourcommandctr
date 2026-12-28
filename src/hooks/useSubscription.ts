import { useState, useEffect, useCallback } from "react";
import { checkSubscription as fetchSubscription } from "@/lib/checkSubscription.functions";
import { createCheckout } from "@/lib/createCheckout.functions";
import { customerPortal } from "@/lib/customerPortal.functions";
import { useAuth } from "@/hooks/useAuth";

interface SubscriptionState {
  subscribed: boolean;
  subscriptionEnd: string | null;
  loading: boolean;
}

export const useSubscription = () => {
  const { user, role } = useAuth();
  const [state, setState] = useState<SubscriptionState>({
    subscribed: false,
    subscriptionEnd: null,
    loading: true,
  });

  const checkSubscription = useCallback(async () => {
    if (!user) {
      setState({ subscribed: false, subscriptionEnd: null, loading: false });
      return;
    }
    // Admin always has full access
    if (role === "admin") {
      setState({ subscribed: true, subscriptionEnd: null, loading: false });
      return;
    }
    try {
      const data = await fetchSubscription();
      setState({
        subscribed: data.subscribed,
        subscriptionEnd: data.subscription_end,
        loading: false,
      });
    } catch {
      setState((s) => ({ ...s, loading: false }));
    }
  }, [user, role]);

  useEffect(() => {
    checkSubscription();
    const interval = setInterval(checkSubscription, 60000);
    return () => clearInterval(interval);
  }, [checkSubscription]);

  const startCheckout = async () => {
    const data = await createCheckout();
    if (data?.url) window.open(data.url, "_blank");
  };

  const openPortal = async () => {
    const data = await customerPortal();
    if (data?.url) window.open(data.url, "_blank");
  };

  return { ...state, checkSubscription, startCheckout, openPortal };
};
