/** Values must match the reason check on content_reports. */
export const REPORT_REASONS = [
  { value: "harassment", label: "Harassment or bullying" },
  { value: "hate", label: "Hate speech" },
  { value: "sexual", label: "Sexual content" },
  { value: "violence", label: "Violence or threats" },
  { value: "scam", label: "Scam or spam" },
  { value: "other", label: "Something else" },
] as const;
