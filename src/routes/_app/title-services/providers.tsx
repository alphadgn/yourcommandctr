import { createFileRoute } from "@tanstack/react-router";
import OtherTitleServicesPage from "@/pages/OtherTitleServicesPage";

export const Route = createFileRoute("/_app/title-services/providers")({
  component: OtherTitleServicesPage,
});
