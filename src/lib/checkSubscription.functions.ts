import { createServerFn } from "@tanstack/react-start";
import { requestUser } from "./backend.server";
import { stripeClient } from "./stripe.server";

export type SubscriptionStatus = { subscribed: boolean; subscription_end: string | null };

export const checkSubscription = createServerFn({ method: "POST" }).handler(
  async (): Promise<SubscriptionStatus> => {
    const stripe = stripeClient();
    const user = await requestUser();
    if (!user) return { subscribed: false, subscription_end: null };
    if (!user.email) throw new Error("User not authenticated or email not available");

    const customers = await stripe.customers.list({ email: user.email, limit: 1 });
    const customer = customers.data[0];
    if (!customer) return { subscribed: false, subscription_end: null };

    const subscriptions = await stripe.subscriptions.list({ customer: customer.id, status: "active", limit: 1 });
    const subscription = subscriptions.data[0];
    if (!subscription) return { subscribed: false, subscription_end: null };

    // Newer Stripe API versions report the period end on the subscription's item.
    const periodEnd =
      (subscription as unknown as { current_period_end?: number }).current_period_end ??
      subscription.items.data[0]?.current_period_end;
    return {
      subscribed: true,
      subscription_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
    };
  },
);
