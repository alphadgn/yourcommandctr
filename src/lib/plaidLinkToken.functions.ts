import { createServerFn } from "@tanstack/react-start";
import { requestUser, secret } from "./backend.server";
import { plaidPost } from "./plaid.server";

export const plaidLinkToken = createServerFn({ method: "POST" }).handler(async () => {
  const user = await requestUser();
  if (!user) throw new Error("Not authenticated");
  if (!secret("PLAID_CLIENT_ID") || !secret("PLAID_SECRET")) throw new Error("Plaid credentials not configured");

  const { ok, data } = await plaidPost<{ link_token?: string }>("/link/token/create", {
    user: { client_user_id: user.id },
    client_name: "AutoHub",
    products: ["auth", "transactions"],
    country_codes: ["US"],
    language: "en",
  });
  if (!ok) throw new Error(`Plaid error: ${JSON.stringify(data)}`);

  return { link_token: data.link_token ?? null };
});
