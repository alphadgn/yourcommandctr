import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import ProfilePage from "@/pages/ProfilePage";

function RouteComponent() {
  return (
    <ProtectedRoute>
      <ProfilePage />
    </ProtectedRoute>
  );
}

export const Route = createFileRoute("/_app/profile")({
  component: RouteComponent,
});
