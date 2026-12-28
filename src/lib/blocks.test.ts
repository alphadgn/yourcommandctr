import { describe, expect, it } from "vitest";
import { participantUserId, withoutBlocked } from "./blocks";

const member = "11111111-2222-3333-4444-555555555555";

describe("blocking", () => {
  it("hides only the blocked member's posts", () => {
    const rows = [{ user_id: member }, { user_id: "other" }];
    expect(withoutBlocked(rows, (row) => row.user_id, new Set([member]))).toEqual([{ user_id: "other" }]);
  });

  it("finds the member behind a voice participant", () => {
    expect(participantUserId(`voice-${member}-99999999-8888-7777-6666-555555555555`)).toBe(member);
    expect(participantUserId("unknown")).toBe("");
  });
});
