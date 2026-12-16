// @vitest-environment happy-dom
/**
 * Behavioral tests for resizing a live MapLibre map when its viewport or
 * canvas container changes size, including when a docked drawer shrinks the
 * map without a window resize.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@/test-utils";
import { useMapWindowResize } from "@/views/GisApp/MapCanvas/useMapWindowResize/useMapWindowResize";
import type { RefObject } from "react";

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
    disconnect: (): void => {
      resizeObserverState.observedElements.clear();
    },
  };
}

function _mapRef(): RefObject<
  { resize: ReturnType<typeof vi.fn> } | undefined
> {
  return { current: { resize: vi.fn() } };
}

describe("useMapWindowResize", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resizeObserverState.onResize = undefined;
    resizeObserverState.observedElements.clear();
  });

  it("resizes the map when its canvas container changes size", () => {
    vi.stubGlobal("ResizeObserver", _FakeResizeObserver);
    const mapRef = _mapRef();
    const container = document.createElement("div");
    const containerRef = { current: container };

    renderHook(() => {
      return useMapWindowResize(mapRef, containerRef);
    });

    expect(resizeObserverState.observedElements).toEqual(new Set([container]));
    act(() => {
      resizeObserverState.onResize?.();
    });
    expect(mapRef.current?.resize).toHaveBeenCalledOnce();
  });
});
