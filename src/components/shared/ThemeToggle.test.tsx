import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThemeToggle } from "./ThemeToggle";

const theme = vi.hoisted(() => ({ resolvedTheme: "dark", setTheme: vi.fn() }));
vi.mock("next-themes", () => ({ useTheme: () => theme }));
afterEach(() => { cleanup(); theme.setTheme.mockClear(); });

describe("theme switching", () => {
  it("changes dark mode to light", () => {
    theme.resolvedTheme = "dark";
    render(<ThemeToggle />);
    const toggle = screen.getByRole("switch", { name: "Dark mode" });
    expect(toggle).toBeChecked();
    fireEvent.click(toggle);
    expect(theme.setTheme).toHaveBeenCalledWith("light");
  });
  it("changes light mode to dark", () => {
    theme.resolvedTheme = "light";
    render(<ThemeToggle />);
    const toggle = screen.getByRole("switch", { name: "Dark mode" });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(theme.setTheme).toHaveBeenCalledWith("dark");
  });
});