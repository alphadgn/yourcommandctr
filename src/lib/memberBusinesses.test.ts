import { describe, expect, it } from "vitest";
import { memberBusinessPhones } from "./memberBusinesses";

describe("a member's business numbers", () => {
  it("lists only numbers from businesses that member registered", () => {
    const rows = [
      { owner_id: "mustafa", name: "Zipp Auto Sales LLC", phone: "6784467343" },
      { owner_id: "mustafa", name: "No number", phone: null },
      { owner_id: "someone", name: "Other", phone: "4040000000" },
    ];
    expect(memberBusinessPhones(rows, "mustafa").map((b) => b.phone)).toEqual(["6784467343"]);
  });
});
