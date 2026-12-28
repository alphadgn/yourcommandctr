import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import AdminPage from "@/pages/AdminPage";

function RouteComponent() {
  return (
    <ProtectedRoute>
      <AdminPage />
    </ProtectedRoute>
  );
}

export const Route = createFileRoute("/_app/admin/")({
  component: RouteComponent,
});
