import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import AdminUsersPage from "@/pages/AdminUsersPage";

function RouteComponent() {
  return (
    <ProtectedRoute>
      <AdminUsersPage />
    </ProtectedRoute>
  );
}

export const Route = createFileRoute("/_app/admin/users")({
  component: RouteComponent,
});
