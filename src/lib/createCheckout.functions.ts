import { createServerFn } from "@tanstack/react-start";
import { trustedOrigin } from "../../supabase/functions/_shared/origins.ts";
import { requestOrigin, requestUser } from "./backend.server";
import { stripeClient } from "./stripe.server";

export const createCheckout = createServerFn({ method: "POST" }).handler(async () => {
  const user = await requestUser();
  if (!user?.email) throw new Error("User not authenticated or email not available");

  const stripe = stripeClient();
  const customers = await stripe.customers.list({ email: user.email, limit: 1 });
  const customerId = customers.data[0]?.id;

  // Payment pages only ever return to one of the app's own addresses.
  const origin = trustedOrigin(requestOrigin());
  const session = await stripe.checkout.sessions.create({
    ...(customerId ? { customer: customerId } : { customer_email: user.email }),
    line_items: [{ price: "price_1TKfgrGj2O2ocmzxku0XUvD4", quantity: 1 }],
    mode: "subscription",
    success_url: `${origin}/profile?subscription=success`,
    cancel_url: `${origin}/profile?subscription=canceled`,
  });

  return { url: session.url };
});
