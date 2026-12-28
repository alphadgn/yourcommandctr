import { ArrowLeft } from "lucide-react";
import { useNavigate, useLocation } from "@/lib/router-compat";

export const BackButton = () => {
  const navigate = useNavigate();
  const location = useLocation();

  if (location.pathname === "/" || location.pathname === "/index") return null;

  return (
    <button
      onClick={() => navigate(-1)}
      className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-4"
    >
      <ArrowLeft className="h-4 w-4" />
      Back
    </button>
  );
};
