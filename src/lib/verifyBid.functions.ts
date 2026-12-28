import { createServerFn } from "@tanstack/react-start";
import { adminClient, requestUser } from "./backend.server";
import { plaidBalance } from "./plaid.server";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const moneyPattern = /^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/;

export type VerifyBidResult =
  | { success: true; message: string; bid_id: string | null; balance: number; error?: undefined }
  | {
      error: string;
      blacklisted?: boolean;
      needs_bank?: boolean;
      insufficient_funds?: boolean;
      invalid_bid?: boolean;
      balance?: number;
    };

export const verifyBid = createServerFn({ method: "POST" })
  .inputValidator((value: unknown) => (value && typeof value === "object" ? (value as Record<string, unknown>) : {}))
  .handler(async ({ data }): Promise<VerifyBidResult> => {
    const user = await requestUser();
    if (!user) return { error: "Not authenticated" };

    const { bid_amount, vehicle_id } = data;
    if (
      typeof bid_amount !== "number" ||
      !Number.isFinite(bid_amount) ||
      bid_amount <= 0 ||
      bid_amount > 9_999_999_999.99 ||
      !moneyPattern.test(String(bid_amount))
    ) {
      return { error: "bid_amount must be a positive number with at most two decimal places" };
    }
    if (typeof vehicle_id !== "string" || !uuidPattern.test(vehicle_id)) {
      return { error: "vehicle_id must be a valid UUID" };
    }

    const db = adminClient();

    const { data: blacklist } = await db
      .from("blacklisted_bidders")
      .select("*")
      .eq("user_id", user.id)
      .is("reinstated_at", null)
      .limit(1);
    if (blacklist && blacklist.length > 0) {
      return { error: "Your account is blacklisted from bidding. Contact admin for review.", blacklisted: true };
    }

    const { data: connection } = await db.from("plaid_connections").select("*").eq("user_id", user.id).limit(1);
    const plaidConnection = connection?.[0] as { access_token: string } | undefined;
    if (!plaidConnection) {
      return { error: "You must connect a bank account before bidding.", needs_bank: true };
    }

    // Fresh balance from the bank, then remember it.
    const balance = await plaidBalance(plaidConnection.access_token);
    if (!balance.ok) throw new Error("Balance check failed");
    await db
      .from("plaid_connections")
      .update({ available_balance: balance.total, last_balance_check: new Date().toISOString() })
      .eq("user_id", user.id);

    if (balance.total < bid_amount) {
      return {
        error: `Insufficient funds. Your available balance is $${balance.total.toLocaleString()} but your bid is $${bid_amount.toLocaleString()}.`,
        insufficient_funds: true,
        balance: balance.total,
      };
    }

    // The RPC locks the auction/vehicle rows and re-checks the live window and
    // current high bid in the same transaction as the insert.
    const { data: bidId, error: bidError } = await db.rpc("place_bid_atomic", {
      p_user_id: user.id,
      p_vehicle_id: vehicle_id,
      p_amount: bid_amount,
    });
    if (bidError) {
      if (["PT404", "PT409", "PT422"].includes(bidError.code)) return { error: bidError.message, invalid_bid: true };
      throw new Error(bidError.message);
    }

    return { success: true, message: "Bid placed successfully!", bid_id: (bidId as string | null) ?? null, balance: balance.total };
  });
