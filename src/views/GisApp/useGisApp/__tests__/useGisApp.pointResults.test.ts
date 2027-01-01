// @vitest-environment happy-dom
/** How grouped point results page, drill in, and get discarded. */
import { Model } from "@avandar/models";
import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid";
import { act } from "@/test-utils";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import {
  changePage,
  getPages,
  openLastRowOfB,
  renderPagedStack,
  renderStackedLayers,
} from "./useGisApp.stackedPoints.fixtures";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { QueryDataSource } from "$/models/queries/QueryDataSource/QueryDataSource";

type Stack = ReturnType<typeof renderStackedLayers>;

/** Clicks two stacked rows, then a cluster bubble of layer A. */
function _clickStackThenCluster() {
  const stack = renderStackedLayers();
  const cluster = {
    sourceId: "ava-map-source-cluster",
    clusterId: 7,
    pointCount: 6,
    coordinates: [10, 10] as [number, number],
    layerId: MapLayerIds.toLayerId(stack.a.id),
  };
  stack.click(stack.hitA(0), [stack.hitB(0)]);
  act(() => {
    stack.result.current.onMapClusterClick(cluster);
  });
  return { ...stack, cluster };
}

function _setLayers(
  options: Readonly<{
    stack: Stack;
    getLayers: (layers: readonly MapLayer.T[]) => MapLayer.T[];
  }>,
): void {
  act(() => {
    options.stack.result.current.updateConfig((current) => {
      return { ...current, layers: options.getLayers(current.layers) };
    });
  });
}

/** Removes layer B while one of its rows is open. */
function _removeOwnerOfOpenRow() {
  const stack = openLastRowOfB();
  const layersBefore = stack.result.current.mapConfig.layers;
  _setLayers({
    stack,
    getLayers: (layers) => {
      return layers.filter((layer) => {
        return layer.id !== stack.b.id;
      });
    },
  });
  return { ...stack, layersBefore };
}

/** Renames layer B while one of its rows is open. */
function _renameOwnerOfOpenRow() {
  const stack = openLastRowOfB();
  _setLayers({
    stack,
    getLayers: (layers) => {
      return layers.map((layer) => {
        return layer.id === stack.b.id ? { ...layer, name: "Schools" } : layer;
      });
    },
  });
  return stack;
}

function _makeDataset(): Dataset.T {
  return Model.make("Dataset", { id: uuid<Dataset.Id>() }) as Dataset.T;
}

function _setSourceOfB(
  options: Readonly<{
    stack: Stack;
    dataSource: QueryDataSource.T | undefined;
  }>,
): void {
  const { stack, dataSource } = options;
  _setLayers({
    stack,
    getLayers: (layers) => {
      return layers.map((layer) => {
        return layer.id === stack.b.id
          ? MapLayerUpdates.withDataSource({ layer, dataSource })
          : layer;
      });
    },
  });
}

/** Gives layer B a data source, then clicks and opens one of its rows. */
function _openRowOfSourcedB() {
  const stack = renderStackedLayers();
  const dataSource = _makeDataset();
  _setSourceOfB({ stack, dataSource });
  stack.click(stack.hitA(0), [stack.hitB(0)]);
  const openRow = (): void => {
    act(() => {
      stack.result.current.pointResults?.onView({
        layerId: stack.b.id,
        feature: stack.hitB(0).feature,
      });
    });
  };
  return { ...stack, dataSource, openRow };
}

describe("useGisApp grouped results after a data source change", () => {
  it("closes the list when an owner's source is replaced", () => {
    const stack = _openRowOfSourcedB();

    _setSourceOfB({ stack, dataSource: _makeDataset() });

    expect(stack.result.current.isInspectorOpen).toBe(false);
    expect(stack.result.current.pointResults).toBeUndefined();
  });

  it("closes an opened row when its owner's source is replaced", () => {
    const stack = _openRowOfSourcedB();
    stack.openRow();

    _setSourceOfB({ stack, dataSource: _makeDataset() });

    expect(stack.result.current.isInspectorOpen).toBe(false);
    expect(stack.result.current.selectedFeature).toBeUndefined();
  });

  it("closes the inspector when an owner's source is cleared", () => {
    const stack = _openRowOfSourcedB();

    _setSourceOfB({ stack, dataSource: undefined });

    expect(stack.result.current.isInspectorOpen).toBe(false);
  });

  it("stays closed when the original source is restored", () => {
    const stack = _openRowOfSourcedB();
    _setSourceOfB({ stack, dataSource: _makeDataset() });

    _setSourceOfB({ stack, dataSource: stack.dataSource });

    expect(stack.result.current.isInspectorOpen).toBe(false);
  });

  it.each([
    {
      change: "renamed",
      edit: (layer: MapLayer.T): MapLayer.T => {
        return { ...layer, name: "Schools" };
      },
    },
    {
      change: "given another popup",
      edit: (layer: MapLayer.T): MapLayer.T => {
        return { ...layer, popup: { columnIds: [], action: undefined } };
      },
    },
    {
      change: "pointed at the same source again",
      edit: (layer: MapLayer.T): MapLayer.T => {
        return MapLayerUpdates.withDataSource({
          layer,
          dataSource: { ...layer.source.dataSource! },
        });
      },
    },
  ])("stays open when an owner is $change", ({ edit }) => {
    const stack = _openRowOfSourcedB();

    _setLayers({
      stack,
      getLayers: (layers) => {
        return layers.map((layer) => {
          return layer.id === stack.b.id ? edit(layer) : layer;
        });
      },
    });

    expect(stack.result.current.pointResults?.groups).toHaveLength(2);
  });
});

describe("useGisApp grouped point results", () => {
  it("pages one group without moving the other", () => {
    const stack = renderPagedStack();

    changePage({ stack, layer: stack.b, page: 2 });

    expect(getPages(stack)).toEqual([1, 2]);
  });

  it("binds the opened row to the layer that owns it", () => {
    const { result, b } = openLastRowOfB();

    expect(result.current.pointDetailLayer?.id).toBe(b.id);
  });

  it("opens the chosen row from the grouped results", () => {
    const { result } = openLastRowOfB();

    expect(result.current.selectedFeature?.id).toBe(51);
  });

  it("releases the opened row's layer on Back", () => {
    const { result } = openLastRowOfB();

    act(() => {
      result.current.onBackToTable();
    });

    expect(result.current.pointDetailLayer).toBeUndefined();
  });

  it("closes the opened row on Back", () => {
    const { result } = openLastRowOfB();

    act(() => {
      result.current.onBackToTable();
    });

    expect(result.current.selectedFeature).toBeUndefined();
  });

  it("keeps each group's page through details and Back", () => {
    const stack = openLastRowOfB();

    act(() => {
      stack.result.current.onBackToTable();
    });

    expect(getPages(stack)).toEqual([2, 2]);
  });

  it("starts a replacement click on page one", () => {
    const stack = openLastRowOfB();

    stack.clickStack();

    expect(getPages(stack)).toEqual([1, 1]);
  });

  it("drops the opened row on a replacement click", () => {
    const { result, clickStack } = openLastRowOfB();

    clickStack();

    expect(result.current.selectedFeature).toBeUndefined();
  });

  it("replaces grouped results with a cluster", () => {
    const { result } = _clickStackThenCluster();

    expect(result.current.pointResults).toBeUndefined();
  });

  it("selects the clicked cluster in place of grouped results", () => {
    const { result, cluster } = _clickStackThenCluster();

    expect(result.current.selectedCluster).toEqual(cluster);
  });

  it("groups both layers again after a cluster", () => {
    const { result, hitA, hitB, click } = _clickStackThenCluster();

    click(hitA(0), [hitB(0)]);

    expect(result.current.pointResults?.groups).toHaveLength(2);
  });

  it("clears the cluster on a later stacked click", () => {
    const { result, hitA, hitB, click } = _clickStackThenCluster();

    click(hitA(0), [hitB(0)]);

    expect(result.current.selectedCluster).toBeUndefined();
  });

  it("replaces grouped results with a direct click", () => {
    const { result, hitA, hitB, click } = renderStackedLayers();
    click(hitA(0), [hitB(0)]);

    click(hitA(1));

    expect(result.current.pointResults).toBeUndefined();
  });

  it("opens the directly clicked row over grouped results", () => {
    const { result, hitA, hitB, click } = renderStackedLayers();
    click(hitA(0), [hitB(0)]);

    click(hitA(1));

    expect(result.current.selectedFeature?.id).toBe(1);
  });

  it("closes the inspector on Close", () => {
    const { result } = openLastRowOfB();

    act(() => {
      result.current.closeInspector();
    });

    expect(result.current.isInspectorOpen).toBe(false);
  });

  it("drops the opened row on Close", () => {
    const { result } = openLastRowOfB();

    act(() => {
      result.current.closeInspector();
    });

    expect(result.current.selectedFeature).toBeUndefined();
  });

  it("discards the results on Close", () => {
    const { result } = openLastRowOfB();

    act(() => {
      result.current.closeInspector();
    });

    expect(result.current.pointResults).toBeUndefined();
  });

  it("closes the inspector when an owner layer is removed", () => {
    const { result } = _removeOwnerOfOpenRow();

    expect(result.current.isInspectorOpen).toBe(false);
  });

  it("discards the results when an owner layer is removed", () => {
    const { result } = _removeOwnerOfOpenRow();

    expect(result.current.pointResults).toBeUndefined();
  });

  it("drops the opened row when its owner layer is removed", () => {
    const { result } = _removeOwnerOfOpenRow();

    expect(result.current.selectedFeature).toBeUndefined();
  });

  it("stays closed when a removed owner layer is restored", () => {
    const stack = _removeOwnerOfOpenRow();

    _setLayers({
      stack,
      getLayers: () => {
        return [...stack.layersBefore];
      },
    });

    expect(stack.result.current.isInspectorOpen).toBe(false);
  });

  it("lists a group under its owner's current settings", () => {
    const { result } = _renameOwnerOfOpenRow();

    expect(result.current.pointResults?.groups[1]?.layer.name).toBe("Schools");
  });

  it("shows the opened row under its owner's current settings", () => {
    const { result } = _renameOwnerOfOpenRow();

    expect(result.current.pointDetailLayer?.name).toBe("Schools");
  });
});
