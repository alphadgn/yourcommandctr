/** True when the account has two-step verification on and this sign-in has not passed it. */
export function needsTwoStepCode(session: {
  access_token: string;
  user: { factors?: { status: string }[] };
} | null): boolean {
  if (!session?.user.factors?.some((factor) => factor.status === "verified")) return false;
  try {
    const payload = session.access_token.split(".")[1] ?? "";
    const claims = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as { aal?: string };
    return claims.aal !== "aal2";
  } catch {
    return true;
  }
}
