import { daily, defineSchedule, registerWorkflows } from "@lovable.dev/workflows-sdk";
import { securityScan } from "./security-scan";

const everySixHours = defineSchedule({
  id: "security-scan-every-6-hours",
  workflow: securityScan,
  cadence: daily({ at: [0, 6, 12, 18] }),
  timeZone: "UTC",
  input: {},
});

export default registerWorkflows({ workflows: [securityScan], triggers: [everySixHours] });
