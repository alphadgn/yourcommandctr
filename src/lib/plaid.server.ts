import { secret } from "./backend.server";

type PlaidBalanceResponse = { accounts?: Array<{ balances?: { available?: number | null } }> };

export async function plaidPost<T>(path: string, body: Record<string, unknown>) {
  const response = await fetch(`https://sandbox.plaid.com${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ client_id: secret("PLAID_CLIENT_ID"), secret: secret("PLAID_SECRET"), ...body }),
  });
  return { ok: response.ok, data: (await response.json()) as T };
}

export async function plaidBalance(accessToken: string) {
  const { ok, data } = await plaidPost<PlaidBalanceResponse>("/accounts/balance/get", { access_token: accessToken });
  return {
    ok,
    data,
    total: data.accounts?.reduce((sum, account) => sum + (account.balances?.available || 0), 0) || 0,
  };
}
