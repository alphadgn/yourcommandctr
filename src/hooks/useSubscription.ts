import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { checkSubscription as fetchSubscription } from "@/lib/checkSubscription.functions";
import { createCheckout } from "@/lib/createCheckout.functions";
import { customerPortal } from "@/lib/customerPortal.functions";
import { useAuth } from "@/hooks/useAuth";

/** The tab opens during the tap, so phone browsers don't block it after the wait. */
const openBillingPage = async (load: () => Promise<{ url: string | null }>) => {
  const tab = window.open("", "_blank");
  try {
    const { url } = await load();
    if (!url) throw new Error("The payment page did not open. Please try again.");
    if (tab) {
      tab.opener = null;
      tab.location.href = url;
    } else {
      window.location.assign(url);
    }
  } catch (error) {
    tab?.close();
    throw error;
  }
};

export const useSubscription = () => {
  const { user, role, roleLoading } = useAuth();
  // Admin always has full access
  const isAdmin = role === "admin";
  const { data, isPending, refetch } = useQuery({
    queryKey: ["subscription", user?.id],
    queryFn: () => fetchSubscription(),
    enabled: !!user && !roleLoading && !isAdmin,
    refetchInterval: 60000,
    staleTime: 30000,
    retry: 1,
  });

  const checkSubscription = useCallback(() => {
    void refetch();
  }, [refetch]);

  return {
    subscribed: isAdmin || (!!user && data?.subscribed === true),
    subscriptionEnd: data?.subscription_end ?? null,
    loading: !!user && (roleLoading || (!isAdmin && isPending)),
    /** False while the plan is unknown, including when the check failed. */
    known: !user || isAdmin || data !== undefined,
    checkSubscription,
    startCheckout: () => openBillingPage(() => createCheckout()),
    openPortal: () => openBillingPage(() => customerPortal()),
  };
};
