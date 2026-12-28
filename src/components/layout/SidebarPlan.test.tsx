import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SidebarPlan } from "./SidebarPlan";

const mocks = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  plan: { subscribed: false, loading: false, known: true },
  startCheckout: vi.fn(),
  navigate: vi.fn(),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("@/hooks/useSubscription", () => ({ useSubscription: () => ({ ...mocks.plan, startCheckout: mocks.startCheckout }) }));
vi.mock("@/lib/router-compat", () => ({ useNavigate: () => mocks.navigate }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

afterEach(cleanup);
beforeEach(() => {
  vi.resetAllMocks();
  mocks.user = { id: "u1" };
  mocks.plan = { subscribed: false, loading: false, known: true };
});
const open = () => render(<SidebarPlan onClose={vi.fn()} />);
const upgrade = () => screen.queryByRole("button", { name: "Upgrade" });

describe("side menu Upgrade button", () => {
  it("is hidden for a current subscription", () => {
    mocks.plan.subscribed = true;
    open();
    expect(upgrade()).not.toBeInTheDocument();
  });
  it("starts checkout without a current subscription", async () => {
    mocks.startCheckout.mockResolvedValue(undefined);
    open();
    fireEvent.click(upgrade()!);
    await waitFor(() => expect(mocks.startCheckout).toHaveBeenCalledOnce());
  });
  it("sends a signed-out visitor to sign in", () => {
    mocks.user = null;
    open();
    fireEvent.click(upgrade()!);
    expect(mocks.navigate).toHaveBeenCalledWith("/auth");
    expect(mocks.startCheckout).not.toHaveBeenCalled();
  });
  it("is not offered while the subscription is unknown", () => {
    mocks.plan.known = false;
    open();
    expect(upgrade()).not.toBeInTheDocument();
  });
});
