/** The map widget forwards its source and follows the measured box height. */
import { useEffect } from "react";
import { expect, it, vi } from "vitest";
import { act, render, waitFor } from "@/test-utils";
import { MapGadgetWidget } from "./MapGadgetWidget";
import type { GadgetDataSource } from "../../GadgetDataSource.types";

const mock = vi.hoisted(() => {
  return { mounts: 0, props: undefined as unknown };
});
const observers = new Map<Element, ResizeObserverCallback>();
const TestResizeObserver = vi.fn(function (
  callback: ResizeObserverCallback,
): ResizeObserver {
  return {
    observe: (element) => {
      observers.set(element, callback);
    },
    unobserve: (element) => {
      observers.delete(element);
    },
    disconnect: () => {},
  };
});
vi.mock("@/views/GisApp/MapViewer/MapViewer", () => {
  return {
    MapViewer: (props: unknown) => {
      mock.props = props;
      useEffect(function countViewerMount() {
        mock.mounts += 1;
      }, []);
      return null;
    },
  };
});
it("passes the source and display, and resizes without remounting", async () => {
  vi.stubGlobal("ResizeObserver", TestResizeObserver);
  const source = { type: "live", mapId: "map", workspaceId: "workspace" };
  const getMapSource = vi.fn().mockReturnValue(source);
  const settings = {
    mapId: "map",
    view: { type: "bookmark" as const, bookmarkId: "bookmark" },
    showLegend: false,
    isInteractive: true,
  };
  const props = {
    block: { id: "b", type: "gadget" as const, kind: "map", settings: {} },
    settings,
    data: {
      key: "test",
      load: vi.fn(),
      getMapSource,
      getFields: vi.fn(),
      getFieldValues: vi.fn(),
    } satisfies GadgetDataSource,
    filters: [],
    mode: "read" as const,
  };
  const { container } = render(<MapGadgetWidget {...props} />);
  const measure = (height: number): void => {
    act(() => {
      return observers.get(container.querySelector("div[style]")!)?.(
        [{ contentRect: { height, width: 400 } } as ResizeObserverEntry],
        {} as ResizeObserver,
      );
    });
  };
  expect(observers.has(container.querySelector("div[style]")!)).toBe(true);
  measure(300);
  await waitFor(() => {
    return expect(mock.props).toEqual({
      source,
      display: {
        camera: settings.view,
        heightPx: 300,
        showLegend: false,
        isInteractive: true,
        useOfflineBasemap: true,
      },
    });
  });
  expect(getMapSource).toHaveBeenCalledWith("map");
  expect(mock.props).toEqual({
    source,
    display: {
      camera: settings.view,
      heightPx: 300,
      showLegend: false,
      isInteractive: true,
      useOfflineBasemap: true,
    },
  });
  measure(500);
  await waitFor(() => {
    return expect(mock.props).toEqual({
      source,
      display: {
        camera: settings.view,
        heightPx: 500,
        showLegend: false,
        isInteractive: true,
        useOfflineBasemap: true,
      },
    });
  });
  expect(mock.mounts).toBe(1);
});
