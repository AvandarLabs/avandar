/** The map widget forwards its source and follows the measured box height. */
import { useEffect } from "react";
import { expect, it, vi } from "vitest";
import { act, render, waitFor } from "@/test-utils";
import { MapGadgetWidget } from "./MapGadgetWidget";
import type { GadgetDataSource } from "../GadgetDataSource.types";

const mock = vi.hoisted(() => ({ mounts: 0, props: undefined as unknown }));
const observers = new Map<Element, ResizeObserverCallback>();
class TestResizeObserver {
  callback: ResizeObserverCallback;
  constructor(callback: ResizeObserverCallback) { this.callback = callback; }
  observe(element: Element): void { observers.set(element, this.callback); }
  disconnect(): void {}
}
vi.mock("@/views/GisApp/MapViewer/MapViewer", () => ({ MapViewer: (props: unknown) => {
  mock.props = props;
  useEffect(() => { mock.mounts += 1; }, []);
  return null;
} }));
it("passes the source and display, and resizes without remounting", async () => {
  vi.stubGlobal("ResizeObserver", TestResizeObserver);
  const source = { type: "live", mapId: "map", workspaceId: "workspace" };
  const getMapSource = vi.fn().mockReturnValue(source);
  const settings = { mapId: "map", view: { type: "bookmark" as const, bookmarkId: "bookmark" }, showLegend: false, isInteractive: true };
  const props = { block: { id: "b", type: "gadget" as const, kind: "map", settings: {} }, settings, data: { getMapSource } as unknown as GadgetDataSource, filters: [], mode: "read" as const };
  const { container } = render(<MapGadgetWidget {...props} />);
  const measure = (height: number): void => {
    act(() => observers.get(container.querySelector("div[style]")!)?.([{ contentRect: { height, width: 400 } } as ResizeObserverEntry], {} as ResizeObserver));
  };
  expect(observers.has(container.querySelector("div[style]")!)).toBe(true);
  measure(300);
  await waitFor(() => expect(mock.props).toEqual({ source, display: { camera: settings.view, heightPx: 300, showLegend: false, isInteractive: true } }));
  expect(getMapSource).toHaveBeenCalledWith("map");
  expect(mock.props).toEqual({ source, display: { camera: settings.view, heightPx: 300, showLegend: false, isInteractive: true } });
  measure(500);
  await waitFor(() => expect(mock.props).toEqual({ source, display: { camera: settings.view, heightPx: 500, showLegend: false, isInteractive: true } }));
  expect(mock.mounts).toBe(1);
});
