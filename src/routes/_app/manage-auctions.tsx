import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import AuctionsPage from "@/pages/AuctionsPage";

// Distinct keys: switching between watching and hosting must drop the media connection.
function RouteComponent() {
  return (
    <ProtectedRoute>
      <AuctionsPage key="manage" manage />
    </ProtectedRoute>
  );
}

export const Route = createFileRoute("/_app/manage-auctions")({
  component: RouteComponent,
});
