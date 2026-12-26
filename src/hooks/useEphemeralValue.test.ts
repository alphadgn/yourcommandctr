import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useEphemeralValue } from "./useEphemeralValue";
import { PHONE_DISPLAY_MS, PHONE_REASONS } from "@/lib/phonePrivacy";
import migration from "../../drizzle/migrations/0010_phone_privacy_access_audit.sql?raw";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

const visibility = (state: "hidden" | "visible") =>
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });

const shown = () => {
  const hook = renderHook(({ scope }) => useEphemeralValue<string>(scope, PHONE_DISPLAY_MS), {
    initialProps: { scope: "viewer-a:member-1" },
  });
  act(() => { hook.result.current.capture()("synthetic-number"); });
  expect(hook.result.current.value).toBe("synthetic-number");
  return hook;
};

describe("a shown phone number", () => {
  beforeEach(() => { vi.useFakeTimers(); visibility("visible"); });
  afterEach(() => { vi.useRealTimers(); visibility("visible"); });

  it("expires after 30 seconds", () => {
    const { result } = shown();
    act(() => { vi.advanceTimersByTime(29_999); });
    expect(result.current.value).not.toBeNull();
    act(() => { vi.advanceTimersByTime(1); });
    expect(result.current.value).toBeNull();
  });

  it.each(["blur", "pagehide"])("clears on %s", (event) => {
    const { result } = shown();
    act(() => { window.dispatchEvent(new Event(event)); });
    expect(result.current.value).toBeNull();
  });

  it("clears when the app goes to the background", () => {
    const { result } = shown();
    visibility("hidden");
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(result.current.value).toBeNull();
  });

  it("clears when the signed-in account or the member changes", () => {
    const hook = shown();
    hook.rerender({ scope: "viewer-b:member-1" });
    expect(hook.result.current.value).toBeNull();
    hook.rerender({ scope: "viewer-a:member-1" });
    expect(hook.result.current.value).toBeNull();
  });

  it("is gone after leaving the screen and is not kept in the browser", () => {
    shown().unmount();
    const { result } = renderHook(() => useEphemeralValue<string>("viewer-a:member-1", PHONE_DISPLAY_MS));
    expect(result.current.value).toBeNull();
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain("synthetic-number");
  });

  it("discards a reply that arrives after the screen was left or signed out of", () => {
    const { result } = renderHook(() => useEphemeralValue<string>("viewer-a:member-1", PHONE_DISPLAY_MS));
    const reply = result.current.capture();
    act(() => { window.dispatchEvent(new Event("blur")); });
    act(() => { reply("synthetic-number"); });
    expect(result.current.value).toBeNull();
  });
});

describe("viewing reasons", () => {
  it("offers exactly the reasons the database accepts", () => {
    const list = migration.match(/p_reason IN \(([^)]*)\)/)?.[1];
    expect(list?.match(/[a-z_]+/g)).toEqual(PHONE_REASONS.map((r) => r.value));
  });
});
