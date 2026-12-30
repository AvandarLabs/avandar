import { describe, expect, it } from "vitest";
import { getGadgetFrameState } from "./getGadgetFrameState";
import type { OpenedGadgetDescriptor } from "$/models/DataPage/gadgets/defineGadgetDescriptor/defineGadgetDescriptor";

const opened = { isReady: true } as OpenedGadgetDescriptor;
describe("getGadgetFrameState", () => {
  it("distinguishes locked and unconfigured blocks", () => {
    expect(
      getGadgetFrameState({
        opened: undefined,
        load: undefined,
        isLoading: false,
      }),
    ).toEqual({ kind: "locked" });
    expect(
      getGadgetFrameState({
        opened: { ...opened, isReady: false },
        load: undefined,
        isLoading: false,
      }),
    ).toEqual({ kind: "not_set_up" });
  });
  it("preserves ready data during refresh and paused states", () => {
    const result = { type: "map" } as const;
    expect(
      getGadgetFrameState({ opened, load: undefined, isLoading: true }),
    ).toEqual({ kind: "loading" });
    expect(
      getGadgetFrameState({
        opened,
        load: { status: "ready", result },
        isLoading: true,
      }),
    ).toEqual({ kind: "ready", result, isRefreshing: true });
    expect(
      getGadgetFrameState({
        opened,
        load: { status: "paused", result, reason: "limit" },
        isLoading: false,
      }),
    ).toEqual({ kind: "ready", result, isRefreshing: false, paused: "limit" });
    expect(
      getGadgetFrameState({
        opened,
        load: { status: "empty" },
        isLoading: false,
      }),
    ).toEqual({ kind: "empty" });
    (["deleted", "restricted", "failed"] as const).forEach((reason) => {
      expect(
        getGadgetFrameState({
          opened,
          load: { status: "unavailable", reason },
          isLoading: false,
        }),
      ).toEqual({ kind: "unavailable", reason });
    });
  });
  it("keeps placeholder provenance beside visibly retained rows", () => {
    const result = { type: "map" } as const;
    expect(
      getGadgetFrameState({
        opened,
        load: { status: "ready", result },
        isLoading: true,
        isPlaceholderData: true,
      }),
    ).toEqual({
      kind: "ready",
      result,
      isRefreshing: true,
      isPlaceholderData: true,
    });
  });
});
