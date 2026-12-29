// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@/test-utils";
import { useMapChromeInsets } from "@/views/GisApp/shell/useMapChromeInsets/useMapChromeInsets";

const resizeObserverState: {
  onResize: (() => void) | undefined;
  observedElements: Set<Element>;
} = {
  onResize: undefined,
  observedElements: new Set<Element>(),
};

function _FakeResizeObserver(onResize: () => void): {
  observe: (element: Element) => void;
  disconnect: () => void;
} {
  resizeObserverState.onResize = onResize;
  return {
    observe: (element: Element): void => {
      resizeObserverState.observedElements.add(element);
    },
    disconnect: (): void => {},
  };
}

describe("useMapChromeInsets", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resizeObserverState.onResize = undefined;
    resizeObserverState.observedElements.clear();
  });

  it("starts with safe gutters and a fixed bottom clearance", () => {
    vi.stubGlobal("ResizeObserver", _FakeResizeObserver);
    const { result } = renderHook(() => {
      return useMapChromeInsets();
    });

    expect(result.current.insetsRef.current).toEqual({
      top: 24,
      right: 24,
      bottom: 88,
      left: 24,
    });
  });

  it("updates top and side padding when observed chrome resizes", () => {
    vi.stubGlobal("ResizeObserver", _FakeResizeObserver);
    const { result } = renderHook(() => {
      return useMapChromeInsets();
    });
    const topBar = document.createElement("div");
    const leftColumn = document.createElement("div");
    const rightColumn = document.createElement("div");
    Object.defineProperty(topBar, "offsetHeight", {
      configurable: true,
      value: 120,
    });
    Object.defineProperty(leftColumn, "offsetWidth", {
      configurable: true,
      value: 280,
    });
    Object.defineProperty(rightColumn, "offsetWidth", {
      configurable: true,
      value: 360,
    });
    act(() => {
      result.current.topBarRef(topBar);
      result.current.leftColumnRef(leftColumn);
      result.current.rightColumnRef(rightColumn);
    });

    expect(result.current.insetsRef.current).toEqual({
      top: 144,
      right: 384,
      bottom: 88,
      left: 304,
    });
    expect(resizeObserverState.observedElements).toEqual(
      new Set([topBar, leftColumn, rightColumn]),
    );
  });

  it("notifies active subscribers only when chrome clearance changes", () => {
    vi.stubGlobal("ResizeObserver", _FakeResizeObserver);
    const { result } = renderHook(() => {
      return useMapChromeInsets();
    });
    const listener = vi.fn();
    const unsubscribe = result.current.subscribeToInsets(listener);
    const panel = document.createElement("div");
    Object.defineProperty(panel, "offsetWidth", {
      configurable: true,
      value: 280,
    });
    act(() => {
      result.current.leftColumnRef(panel);
    });
    expect(result.current.insetsRef.current.left).toBe(304);
    expect(listener).toHaveBeenCalledTimes(1);
    act(() => {
      resizeObserverState.onResize?.();
    });
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    Object.defineProperty(panel, "offsetWidth", {
      configurable: true,
      value: 320,
    });
    act(() => {
      resizeObserverState.onResize?.();
    });
    expect(result.current.insetsRef.current.left).toBe(344);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("measures chrome immediately when callback refs mount after the effect", () => {
    vi.stubGlobal("ResizeObserver", _FakeResizeObserver);
    const { result } = renderHook(() => {
      return useMapChromeInsets();
    });
    const topBar = document.createElement("div");
    Object.defineProperty(topBar, "offsetHeight", {
      configurable: true,
      value: 120,
    });

    act(() => {
      result.current.topBarRef(topBar);
    });

    expect(result.current.insetsRef.current.top).toBe(144);
    expect(resizeObserverState.observedElements).toContain(topBar);
  });
});
