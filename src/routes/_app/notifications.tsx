import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import NotificationsPage from "@/pages/NotificationsPage";

function RouteComponent() {
  return (
    <ProtectedRoute>
      <NotificationsPage />
    </ProtectedRoute>
  );
}

export const Route = createFileRoute("/_app/notifications")({
  component: RouteComponent,
});
