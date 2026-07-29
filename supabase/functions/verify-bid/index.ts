import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const moneyPattern = /^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/;

type PlaidBalanceResponse = {
  accounts?: Array<{
    balances?: {
      available?: number | null;
    };
  }>;
};

const jsonResponse = (
  body: Record<string, unknown>,
  status = 200,
  extraHeaders: Record<string, string> = {},
) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      ...extraHeaders,
    },
  });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  if (req.method !== "POST") {
    return jsonResponse(
      { error: "Method not allowed" },
      405,
      { Allow: "POST" },
    );
  }

  const supabaseAdmin = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
  );
  const supabaseClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_ANON_KEY") ?? ""
  );

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return jsonResponse({ error: "Not authenticated" }, 401);
    }

    const token = authHeader.slice("Bearer ".length).trim();
    const { data: { user }, error: authError } =
      await supabaseClient.auth.getUser(token);
    if (authError || !user) {
      return jsonResponse({ error: "Not authenticated" }, 401);
    }

    let parsedBody: unknown;
    try {
      parsedBody = await req.json();
    } catch {
      return jsonResponse({ error: "Request body must be valid JSON" }, 400);
    }

    if (
      parsedBody === null ||
      typeof parsedBody !== "object" ||
      Array.isArray(parsedBody)
    ) {
      return jsonResponse({ error: "Request body must be a JSON object" }, 400);
    }

    const requestBody = parsedBody as Record<string, unknown>;
    const { bid_amount, vehicle_id } = requestBody;
    if (
      typeof bid_amount !== "number" ||
      !Number.isFinite(bid_amount) ||
      bid_amount <= 0 ||
      bid_amount > 9_999_999_999.99 ||
      !moneyPattern.test(String(bid_amount))
    ) {
      return jsonResponse(
        { error: "bid_amount must be a positive number with at most two decimal places" },
        400,
      );
    }

    if (typeof vehicle_id !== "string" || !uuidPattern.test(vehicle_id)) {
      return jsonResponse({ error: "vehicle_id must be a valid UUID" }, 400);
    }

    // Check if user is blacklisted
    const { data: blacklist } = await supabaseAdmin.from("blacklisted_bidders")
      .select("*").eq("user_id", user.id).is("reinstated_at", null).limit(1);
    
    if (blacklist && blacklist.length > 0) {
      return jsonResponse({
        error: "Your account is blacklisted from bidding. Contact admin for review.",
        blacklisted: true
      }, 403);
    }

    // Check if user has connected bank account
    const { data: connection } = await supabaseAdmin.from("plaid_connections")
      .select("*").eq("user_id", user.id).limit(1);
    
    if (!connection || connection.length === 0) {
      return jsonResponse({
        error: "You must connect a bank account before bidding.",
        needs_bank: true
      }, 400);
    }

    const plaidConn = connection[0];
    const PLAID_CLIENT_ID = Deno.env.get("PLAID_CLIENT_ID");
    const PLAID_SECRET = Deno.env.get("PLAID_SECRET");

    // Get fresh balance from Plaid
    const balanceRes = await fetch("https://sandbox.plaid.com/accounts/balance/get", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ 
        client_id: PLAID_CLIENT_ID, 
        secret: PLAID_SECRET, 
        access_token: plaidConn.access_token 
      }),
    });
    const balanceData = await balanceRes.json() as PlaidBalanceResponse;
    if (!balanceRes.ok) throw new Error(`Balance check failed`);

    const totalBalance = balanceData.accounts?.reduce(
      (sum, acc) => sum + (acc.balances?.available || 0), 0
    ) || 0;

    // Update stored balance
    await supabaseAdmin.from("plaid_connections").update({
      available_balance: totalBalance,
      last_balance_check: new Date().toISOString(),
    }).eq("user_id", user.id);

    // Check if user has sufficient funds
    if (totalBalance < bid_amount) {
      return jsonResponse({
        error: `Insufficient funds. Your available balance is $${totalBalance.toLocaleString()} but your bid is $${bid_amount.toLocaleString()}.`,
        insufficient_funds: true,
        balance: totalBalance
      }, 400);
    }

    // The RPC locks the auction/vehicle rows and re-checks the live window and
    // current high bid in the same transaction as the insert.
    const { data: bidId, error: bidError } = await supabaseAdmin.rpc(
      "place_bid_atomic",
      {
        p_user_id: user.id,
        p_vehicle_id: vehicle_id,
        p_amount: bid_amount,
      },
    );

    if (bidError) {
      const bidErrorStatuses: Record<string, number> = {
        PT404: 404,
        PT409: 409,
        PT422: 422,
      };
      const status = bidErrorStatuses[bidError.code];
      if (status) {
        return jsonResponse(
          { error: bidError.message, invalid_bid: true },
          status,
        );
      }

      throw new Error(bidError.message);
    }

    return jsonResponse({
      success: true,
      message: "Bid placed successfully!",
      bid_id: bidId,
      balance: totalBalance
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    return jsonResponse({ error: message }, 500);
  }
});
