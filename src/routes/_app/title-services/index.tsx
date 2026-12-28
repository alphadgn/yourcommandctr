import { createFileRoute } from "@tanstack/react-router";
import TitleServicesPage from "@/pages/TitleServicesPage";

export const Route = createFileRoute("/_app/title-services/")({
  component: TitleServicesPage,
});
