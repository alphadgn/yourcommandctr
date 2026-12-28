import { describe, expect, it, vi } from "vitest";
import { deleteAccount, type DeletionDeps } from "./handler";

const setup = (overrides: Partial<DeletionDeps> = {}) => {
  const calls: string[] = [];
  const step = (name: string) => vi.fn(async () => { calls.push(name); });
  const deps: DeletionDeps = {
    authenticate: async () => ({ id: "u1", email: "member@example.test" }),
    verifyPassword: async () => true,
    blocker: async () => null,
    cancelSubscriptions: step("cancel"),
    disconnectBank: step("bank"),
    removeFiles: step("files"),
    eraseData: step("erase"),
    retireSignIn: step("signin"),
    ...overrides,
  };
  return { deps, calls };
};
const input = { password: "secret123", confirm: "DELETE" };

describe("account deletion", () => {
  it("cancels billing before removing data and retires the sign-in last", async () => {
    const { deps, calls } = setup();
    expect((await deleteAccount(deps, "token", input)).status).toBe(200);
    expect(calls).toEqual(["cancel", "bank", "files", "erase", "signin"]);
  });

  it.each([
    ["no sign-in", { authenticate: async () => null }, input, 401],
    ["no confirmation", {}, { password: "secret123" }, 400],
    ["wrong password", { verifyPassword: async () => false }, input, 403],
    ["an open auction commitment", { blocker: async () => "You hold the highest bid" }, input, 409],
    ["a subscription that cannot be cancelled", { cancelSubscriptions: async () => { throw new Error("down"); } }, input, 502],
  ])("removes nothing with %s", async (_label, overrides, body, status) => {
    const { deps, calls } = setup(overrides as Partial<DeletionDeps>);
    expect((await deleteAccount(deps, "token", body)).status).toBe(status);
    expect(calls).not.toContain("erase");
    expect(calls).not.toContain("signin");
  });
});
