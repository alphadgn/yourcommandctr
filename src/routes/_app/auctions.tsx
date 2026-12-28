import { createFileRoute } from "@tanstack/react-router";
import AuctionsPage from "@/pages/AuctionsPage";

// Distinct keys: switching between watching and hosting must drop the media connection.
function RouteComponent() {
  return <AuctionsPage key="join" />;
}

export const Route = createFileRoute("/_app/auctions")({
  component: RouteComponent,
});
