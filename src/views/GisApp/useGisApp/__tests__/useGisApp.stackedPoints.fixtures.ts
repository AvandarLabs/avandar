/** Two stacked point layers and the clicks that hit them. */
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { act, renderHook, TestProviders } from "@/test-utils";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { createAvaMap, useGisApp } from "./useGisApp.fixtures";
import type { PointHit } from "@/views/GisApp/MapCanvas/useLatestMapValues";

/** A point hit at one shared spot; rows differ only by owner and id. */
export function makeHit(
  options: Readonly<{ renderedLayerId: string; id: number | undefined }>,
): PointHit {
  return {
    renderedLayerId: options.renderedLayerId,
    feature: {
      type: "Feature",
      ...(options.id === undefined ? {} : { id: options.id }),
      properties: { name: "Goma" },
      geometry: { type: "Point", coordinates: [10, 10] },
    },
  };
}

/** Makes hits for layer A's base paint and layer B's unclustered paint. */
function _makeHitters(
  options: Readonly<{ a: MapLayer.T; b: MapLayer.T }>,
): Record<"hitA" | "hitB", (id?: number) => PointHit> {
  return {
    hitA: (id) => {
      return makeHit({
        renderedLayerId: MapLayerIds.toLayerId(options.a.id),
        id,
      });
    },
    hitB: (id) => {
      return makeHit({
        renderedLayerId: MapLayerIds.getUnclusteredLayerIdFromLayerId(
          options.b.id,
        ),
        id,
      });
    },
  };
}

type Stack = {
  result: { current: ReturnType<typeof useGisApp> };
  a: MapLayer.T;
  b: MapLayer.T;
  hitA: (id?: number) => PointHit;
  hitB: (id?: number) => PointHit;
  click: (first: PointHit, rest?: readonly PointHit[]) => void;
};

type PagedStack = Stack & {
  clickStack: () => void;
  lastRowOfB: PointHit["feature"];
};

/** Two point layers, saved in the opposite order to the one they are hit in. */
export function renderStackedLayers(
  symbologyOfA?: Extract<
    MapLayer.T["symbology"],
    { type: "proportionalSymbol" }
  >,
): Stack {
  const emptyA = MapLayer.makeEmpty("A");
  const a: MapLayer.T = symbologyOfA
    ? { ...emptyA, symbology: symbologyOfA }
    : emptyA;
  const b = MapLayer.makeEmpty("B");
  const avaMap = createAvaMap({
    ...AvaMapConfig.makeEmpty(),
    layers: [b, a],
  });
  const { result } = renderHook(
    () => {
      return useGisApp(avaMap, "map-salt");
    },
    { wrapper: TestProviders },
  );
  const click = (first: PointHit, rest?: readonly PointHit[]): void => {
    act(() => {
      result.current.onMapFeatureClick(
        first.feature,
        first.renderedLayerId,
        rest,
      );
    });
  };
  return { result, a, b, ..._makeHitters({ a, b }), click };
}

/** The row ids listed under each owner, in display order. */
export function getGroupedIds(
  stack: Readonly<Stack>,
): Array<Array<MapLayer.Id | Array<string | number | undefined>>> | undefined {
  return stack.result.current.pointResults?.groups.map((group) => {
    return [
      group.layer.id,
      group.features.map((feature) => {
        return feature.id;
      }),
    ];
  });
}

/** Each group's current page, in display order. */
export function getPages(stack: Readonly<Stack>): number[] | undefined {
  return stack.result.current.pointResults?.groups.map((group) => {
    return group.page;
  });
}

/** Turns one group's table to the given page. */
export function changePage(
  options: Readonly<{ stack: Stack; layer: MapLayer.T; page: number }>,
): void {
  act(() => {
    options.stack.result.current.pointResults?.onPageChange({
      layerId: options.layer.id,
      page: options.page,
    });
  });
}

function _makeRows(
  options: Readonly<{ count: number; hit: (id: number) => PointHit }>,
): PointHit[] {
  return Array.from({ length: options.count }, (_, id) => {
    return options.hit(id);
  });
}

/** Clicks 51 A rows stacked on 52 B rows, enough for two pages each. */
export function renderPagedStack(): PagedStack {
  const stack = renderStackedLayers();
  const rowsA = _makeRows({ count: 51, hit: stack.hitA });
  const rowsB = _makeRows({ count: 52, hit: stack.hitB });
  const [first, ...rest] = [...rowsA, ...rowsB];
  const clickStack = (): void => {
    stack.click(first!, rest);
  };
  clickStack();
  return { ...stack, clickStack, lastRowOfB: rowsB[51]!.feature };
}

/** Opens B's last row after moving both groups to page 2. */
export function openLastRowOfB(): PagedStack {
  const stack = renderPagedStack();
  changePage({ stack, layer: stack.b, page: 2 });
  changePage({ stack, layer: stack.a, page: 2 });
  act(() => {
    stack.result.current.pointResults?.onView({
      layerId: stack.b.id,
      feature: stack.lastRowOfB,
    });
  });
  return stack;
}
