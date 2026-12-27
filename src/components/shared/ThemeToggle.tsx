import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Switch } from "@/components/ui/switch";

export const ThemeToggle = () => {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <label className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2" title="Light / dark mode">
      <Sun aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
      <Switch
        aria-label="Dark mode"
        checked={resolvedTheme !== "light"}
        onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
      />
      <Moon aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
    </label>
  );
};