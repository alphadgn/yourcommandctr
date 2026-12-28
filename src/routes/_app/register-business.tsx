import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import RegisterBusinessPage from "@/pages/RegisterBusinessPage";

function RouteComponent() {
  return (
    <ProtectedRoute>
      <RegisterBusinessPage />
    </ProtectedRoute>
  );
}

export const Route = createFileRoute("/_app/register-business")({
  component: RouteComponent,
});
