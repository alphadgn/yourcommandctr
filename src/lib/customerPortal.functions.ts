import { createServerFn } from "@tanstack/react-start";
import { trustedOrigin } from "../../supabase/functions/_shared/origins.ts";
import { requestOrigin, requestUser } from "./backend.server";
import { stripeClient } from "./stripe.server";

export const customerPortal = createServerFn({ method: "POST" }).handler(async () => {
  const stripe = stripeClient();
  const user = await requestUser();
  if (!user?.email) throw new Error("User not authenticated or email not available");

  const customers = await stripe.customers.list({ email: user.email, limit: 1 });
  const customer = customers.data[0];
  if (!customer) throw new Error("No Stripe customer found for this user");

  const portalSession = await stripe.billingPortal.sessions.create({
    customer: customer.id,
    return_url: `${trustedOrigin(requestOrigin())}/profile`,
  });

  return { url: portalSession.url };
});
