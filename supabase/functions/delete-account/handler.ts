// Order matters: every check and outside cancellation happens before any data is removed.
export type DeletionDeps = {
  authenticate: (token: string) => Promise<{ id: string; email: string } | null>;
  verifyPassword: (email: string, password: string) => Promise<boolean>;
  blocker: (userId: string) => Promise<string | null>;
  cancelSubscriptions: (email: string) => Promise<void>;
  disconnectBank: (userId: string) => Promise<void>;
  removeFiles: (userId: string) => Promise<void>;
  eraseData: (userId: string) => Promise<void>;
  retireSignIn: (userId: string) => Promise<void>;
};

export type DeletionResult = { status: number; body: { deleted: true } | { error: string } };

const fail = (status: number, error: string): DeletionResult => ({ status, body: { error } });

export async function deleteAccount(
  deps: DeletionDeps,
  token: string | null,
  input: unknown,
): Promise<DeletionResult> {
  const user = token ? await deps.authenticate(token) : null;
  if (!user) return fail(401, "Sign in again to delete your account.");

  const { password, confirm } = (input ?? {}) as { password?: unknown; confirm?: unknown };
  if (typeof password !== "string" || !password || password.length > 200 || confirm !== "DELETE") {
    return fail(400, "Enter your password and type DELETE to confirm.");
  }
  if (!(await deps.verifyPassword(user.email, password))) return fail(403, "That password is not correct.");

  try {
    const reason = await deps.blocker(user.id);
    if (reason) return fail(409, reason);
  } catch {
    return fail(503, "We couldn't check your account. Nothing was deleted. Try again shortly.");
  }

  try {
    await deps.cancelSubscriptions(user.email);
  } catch {
    return fail(502, "We couldn't cancel your subscription, so nothing was deleted. Try again shortly.");
  }

  try {
    await deps.disconnectBank(user.id);
    await deps.removeFiles(user.id);
    await deps.eraseData(user.id);
    await deps.retireSignIn(user.id);
  } catch {
    return fail(500, "Deletion did not finish. Try again, or email support@yourautocc.pro.");
  }
  return { status: 200, body: { deleted: true } };
}
