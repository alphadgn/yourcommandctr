import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { adminClient, requestUser } from "./backend.server";
import { plaidBalance, plaidPost } from "./plaid.server";

const input = z.object({ public_token: z.string().min(1, "public_token is required") });

export const plaidExchangeToken = createServerFn({ method: "POST" })
  .inputValidator((value: unknown) => input.parse(value))
  .handler(async ({ data }) => {
    const user = await requestUser();
    if (!user) throw new Error("Not authenticated");

    const exchange = await plaidPost<{ access_token: string; item_id: string }>("/item/public_token/exchange", {
      public_token: data.public_token,
    });
    if (!exchange.ok) throw new Error(`Plaid exchange error: ${JSON.stringify(exchange.data)}`);

    const balance = await plaidBalance(exchange.data.access_token);
    if (!balance.ok) throw new Error(`Plaid balance error: ${JSON.stringify(balance.data)}`);

    await adminClient()
      .from("plaid_connections")
      .upsert(
        {
          user_id: user.id,
          access_token: exchange.data.access_token,
          item_id: exchange.data.item_id,
          available_balance: balance.total,
          last_balance_check: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      );

    return { success: true, balance: balance.total };
  });
