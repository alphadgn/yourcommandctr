import { createFileRoute } from "@tanstack/react-router";
import PrivacyPage from "@/pages/PrivacyPage";

export const Route = createFileRoute("/_app/privacy")({
  component: PrivacyPage,
});
