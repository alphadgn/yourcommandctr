import { createWorkflow } from "@lovable.dev/workflows-sdk";

export const securityScan = createWorkflow({
  id: "security-scan",
  version: "v1",
  description: "Runs the Admin security scan and saves the result.",
}).handler(async (ctx) => {
  await ctx.step(
    "run-security-scan",
    async () => {
      const { adminClient } = await import("../../backend.server");
      const { error } = await adminClient().rpc("save_security_scan", { _source: "schedule" });
      if (error) throw new Error(error.message);
    },
    {
      retry: { maxAttempts: 3 },
      meta: {
        title: "Run security scan",
        description:
          "Checks account and data access settings and saves the result for administrators to see. It changes no other data and sends no messages.",
      },
    },
  );
});
