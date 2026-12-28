import { createFileRoute } from "@tanstack/react-router";
import { AppLayout } from "@/components/layout/AppLayout";

// Shared frame (side menu and top bar) for every page except sign-in and password reset.
export const Route = createFileRoute("/_app")({
  component: AppLayout,
});
