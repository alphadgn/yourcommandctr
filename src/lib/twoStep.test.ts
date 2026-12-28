import { describe, expect, it } from "vitest";
import { needsTwoStepCode } from "./twoStep";

const session = (aal: string, status?: string) => ({
  access_token: `x.${btoa(JSON.stringify({ aal }))}.y`,
  user: status ? { factors: [{ status }] } : {},
});

describe("two-step verification at sign-in", () => {
  it("asks for a code after a password-only sign-in when two-step is on", () => {
    expect(needsTwoStepCode(session("aal1", "verified"))).toBe(true);
  });
  it("lets the member in once the code is accepted", () => {
    expect(needsTwoStepCode(session("aal2", "verified"))).toBe(false);
  });
  it("never asks a member who has not turned it on", () => {
    expect(needsTwoStepCode(session("aal1"))).toBe(false);
    expect(needsTwoStepCode(session("aal1", "unverified"))).toBe(false);
    expect(needsTwoStepCode(null)).toBe(false);
  });
});
