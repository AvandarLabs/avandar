import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import {
  compileTestSnapshot,
  getFeatures,
  JITTER,
  mockDuckDb,
} from "@/clients/maps/MapSnapshot/compileMapSnapshot/__tests__/compileMapSnapshot.testHelpers";
import { compileMapSnapshot } from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import {
  makePointLayerFixture,
  makeTestQueryColumn,
} from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/__tests__/ClassificationEditor.categorical.fixtures";
import { ClassificationEditor } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationEditor";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { ReactNode } from "react";

const { runCardinalityMock, runDistinctMock, runQueryMock } = vi.hoisted(() => {
  return {
    runCardinalityMock: vi.fn(),
    runDistinctMock: vi.fn(),
    runQueryMock: vi.fn(),
  };
});

vi.mock("@/clients/places/VirtualPlacesStore/VirtualPlacesStore", () => {
  return {
    VirtualPlacesStore: {
      usePlacesDatasetLookup: () => {
        return { datasetIds: new Set(), isResolved: true };
      },
    },
  };
});
vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});
vi.mock(
  "@/clients/queries/ColumnDistinctValues/runColumnDistinctValuesQuery/runColumnDistinctValuesQuery",
  () => {
    return { runColumnDistinctValuesQuery: runDistinctMock };
  },
);
vi.mock(
  "@/clients/queries/ColumnDistinctValues/runColumnCardinalityQuery/runColumnCardinalityQuery",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/clients/queries/ColumnDistinctValues/runColumnCardinalityQuery/runColumnCardinalityQuery")
      >();
    return { ...actual, runColumnCardinalityQuery: runCardinalityMock };
  },
);

const ROWS = ["101 Main St", "102 Main St", "103 Main St"].map(
  (address, index) => {
    return {
      latitude: 40.75 + index / 100,
      longitude: -73.98,
      address,
      facility_type: index === 0 ? "Hospital" : "Clinic",
    };
  },
);

/** A displaced point layer that queries only its coordinates. */
function _makeDisplacedLayer(): {
  layer: MapLayer.Standard;
  address: QueryColumn.T;
} {
  const { layer, lat, lng, facilityType } = makePointLayerFixture();
  const address = makeTestQueryColumn({
    datasetId: layer.source.dataSource!.id as never,
    workspaceId: layer.source.dataSource!.workspaceId,
    name: "address",
  });
  return {
    address,
    layer: {
      ...layer,
      sensitivity: JITTER,
      source: {
        ...layer.source,
        sourceColumns: [lat, lng, address, facilityType],
      },
    },
  };
}

function _renderEditor(initialLayer: MapLayer.T): {
  getLayer: () => MapLayer.T;
  answerCounts: () => Promise<void>;
} {
  const counts = Promise.withResolvers<Record<string, number>>();
  runCardinalityMock.mockReturnValue(counts.promise);
  let savedLayer = initialLayer;
  function Harness(): ReactNode {
    const [layer, setLayer] = useState(savedLayer);
    return (
      <ClassificationEditor
        layer={layer}
        onLayerChange={(update) => {
          savedLayer = update(savedLayer);
          setLayer(savedLayer);
        }}
        onBack={vi.fn()}
      />
    );
  }
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <Harness />
    </QueryClientProvider>,
  );
  return {
    getLayer: () => {
      return savedLayer;
    },
    answerCounts: async () => {
      await act(async () => {
        counts.resolve({ address: 3, facility_type: 2 });
      });
    },
  };
}

function _selectOption(
  options: Readonly<{ select: string; option: string }>,
): void {
  fireEvent.click(screen.getByRole("combobox", { name: options.select }));
  fireEvent.click(
    screen.getByRole("option", { name: options.option, hidden: true }),
  );
}

/** Switches to categories, with `address` suggested until counts arrive. */
function _suggestAddress(): void {
  _selectOption({ select: "Color mode", option: "Categories" });
  expect(screen.getByRole("combobox", { name: "Column" })).toHaveValue(
    "address",
  );
}

async function _waitForCategories(
  harness: ReturnType<typeof _renderEditor>,
): Promise<void> {
  await waitFor(() => {
    expect(harness.getLayer().symbology).toMatchObject({
      color: { type: "categorical", categories: [{ value: "Clinic" }] },
    });
  });
}

function _getQueryColumnNames(layer: MapLayer.T): string[] {
  return layer.source.queryColumns.map(QueryColumn.getDerivedColumnName);
}

beforeEach(() => {
  runDistinctMock.mockResolvedValue({
    values: [{ value: "Clinic", count: 2 }],
    totalDistinctCount: 1,
    totalRowCount: 2,
    hasMore: false,
  });
  mockDuckDb(runQueryMock, { rows: ROWS });
});

describe("ClassificationEditor confirmed category column", () => {
  it("publishes no suggested column when another column is picked before counts arrive", async () => {
    const harness = _renderEditor(_makeDisplacedLayer().layer);
    _suggestAddress();

    _selectOption({ select: "Column", option: "facility_type" });
    await _waitForCategories(harness);

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [
      harness.getLayer(),
    ]);
    expect(getFeatures(snapshot)).toHaveLength(ROWS.length);
    expect(JSON.stringify(snapshot)).not.toContain("Main St");
  });

  it("saves only the column the user picks, not the suggested one", async () => {
    const harness = _renderEditor(_makeDisplacedLayer().layer);
    _suggestAddress();

    _selectOption({ select: "Column", option: "facility_type" });
    await _waitForCategories(harness);

    expect(_getQueryColumnNames(harness.getLayer())).toEqual([
      "latitude",
      "longitude",
      "facility_type",
    ]);
  });

  it("saves only the column the counts choose, not the suggested one", async () => {
    const harness = _renderEditor(_makeDisplacedLayer().layer);
    _suggestAddress();

    await harness.answerCounts();
    await _waitForCategories(harness);

    expect(_getQueryColumnNames(harness.getLayer())).toEqual([
      "latitude",
      "longitude",
      "facility_type",
    ]);
  });

  it("keeps a suggested column the layer already queried when another column is picked", async () => {
    const { layer, address } = _makeDisplacedLayer();
    const harness = _renderEditor({
      ...layer,
      source: {
        ...layer.source,
        queryColumns: [...layer.source.queryColumns, address],
      },
    });
    _suggestAddress();

    _selectOption({ select: "Column", option: "facility_type" });
    await _waitForCategories(harness);

    expect(_getQueryColumnNames(harness.getLayer())).toEqual([
      "latitude",
      "longitude",
      "address",
      "facility_type",
    ]);
  });

  it("saves the suggested column when the user picks it", async () => {
    const harness = _renderEditor(_makeDisplacedLayer().layer);
    _suggestAddress();

    _selectOption({ select: "Column", option: "address" });
    await _waitForCategories(harness);

    expect(_getQueryColumnNames(harness.getLayer())).toEqual([
      "latitude",
      "longitude",
      "address",
    ]);
  });
});
