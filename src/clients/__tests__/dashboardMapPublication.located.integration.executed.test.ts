/**
 * Publishing maps of a located dataset, directly and through a virtual
 * dataset, against native DuckDB: what reaches public storage.
 */

import "fake-indexeddb/auto";
import { i18n } from "@lingui/core";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  COLUMNS,
  EDITED_POSITION,
  FAST_DATASET_ID,
  FIRST_POSITION,
  LIMITED_SETTINGS,
  LOCATED_MAP,
  POLICIES,
  VIRTUAL_DATASET_ID,
  VIRTUAL_MAP,
} from "@/clients/__tests__/dashboardMapPublication.located.data";
import {
  editFoundLocation,
  publishPage,
  readUploadedColumns,
  readUploadedMaps,
  resetLocatedMapPublication,
  withLocatedDuckDb,
} from "@/clients/__tests__/dashboardMapPublication.located.fixtures";
import { locatedMapMocks as mocks } from "@/clients/__tests__/dashboardMapPublication.located.mocks";
import {
  LOCATED_DATASET_ID,
  LOCATED_MATCH_COLUMN_ID,
  LOCATED_STREET_COLUMN_ID,
  LOCATED_WORKSPACE_ID,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { getMapViewerPopupFromClick } from "@/views/GisApp/MapViewer/getMapViewerPopupFromClick/getMapViewerPopupFromClick";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { MapSnapshot } from "@/clients/maps/MapSnapshot/MapSnapshot.types";

const PUBLICATIONS = POLICIES.flatMap((policy) => {
  return [
    { ...policy, kind: "a new page", isRepublish: false },
    { ...policy, kind: "a republished page", isRepublish: true },
  ];
});

const LOCATED_LAYER = LOCATED_MAP.config.layers[0]!;

/** The located dataset's map with a popup that shows no fields. */
const EMPTY_POPUP_MAP: AvaMap.T = {
  ...LOCATED_MAP,
  config: {
    ...LOCATED_MAP.config,
    layers: [{ ...LOCATED_LAYER, popup: { columnIds: [], action: undefined } }],
  },
};

beforeAll(() => {
  i18n.load("en", {});
  i18n.activate("en");
});

beforeEach(async () => {
  vi.resetAllMocks();
  await resetLocatedMapPublication();
});

afterAll(async () => {
  await AvaDexie.DB.delete();
});

/** What a public viewer reads after clicking a published map's first point. */
function _clickFirstPublishedPoint(snapshot: MapSnapshot) {
  const [layer] = snapshot.layers;
  return getMapViewerPopupFromClick({
    config: snapshot.config,
    feature: layer!.featureCollection.features[0]!,
    renderedLayerId: MapLayerIds.toLayerId(layer!.layerId),
    placesDatasetIds: new Set(),
    categoryValueNames: new Map(),
  });
}

/** The located dataset's map with a popup that shows every field. */
const ALL_FIELDS_MAP: AvaMap.T = {
  ...LOCATED_MAP,
  config: {
    ...LOCATED_MAP.config,
    layers: [
      { ...LOCATED_LAYER, popup: { columnIds: "all", action: undefined } },
    ],
  },
};

/** The catalog ids that must never reach a public map file. */
const LOCATED_CATALOG_COLUMN_IDS = COLUMNS.filter(({ datasetId }) => {
  return datasetId === LOCATED_DATASET_ID;
}).map(({ id }) => {
  return id;
});

/**
 * Reads every column of the virtual dataset as a live view does, which keeps
 * its rows for the next reader.
 */
async function _readVirtualLongitudes(): Promise<unknown[]> {
  const { data } = await WorkspaceQuerySession.runQuery({
    rawSql: `SELECT * FROM "${VIRTUAL_DATASET_ID}"`,
    workspaceId: LOCATED_WORKSPACE_ID,
  });
  return data.map((row) => {
    return row.longitude;
  });
}

describe("publishing maps of a located dataset", () => {
  it.each(PUBLICATIONS)(
    "publishes the latest found location of a virtual dataset on $kind under the $policy policy",
    async ({ settings, isRepublish }) => {
      await withLocatedDuckDb(async () => {
        const [firstLongitude] = FIRST_POSITION;
        await expect(_readVirtualLongitudes()).resolves.toEqual([
          firstLongitude,
          firstLongitude,
        ]);
        await editFoundLocation();

        await publishPage({
          settings,
          isRepublish,
          maps: [VIRTUAL_MAP],
          chartDatasetIds: [FAST_DATASET_ID],
        });

        const [snapshot] = await readUploadedMaps();
        const { features } = snapshot!.layers[0]!.featureCollection;
        expect(features).toMatchObject([
          { geometry: { type: "Point", coordinates: [...EDITED_POSITION] } },
        ]);
        expect(features[0]!.properties).toEqual({ street: "123 Main St" });
        expect(mocks.uploadDataset).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({ datasetId: FAST_DATASET_ID }),
        );
      });
    },
  );

  it.each(PUBLICATIONS)(
    "publishes stacked points at their true position with how they matched on $kind under the $policy policy",
    async ({ settings, isRepublish }) => {
      const savedConfig = structuredClone(LOCATED_MAP.config);
      await withLocatedDuckDb(async () => {
        await publishPage({ settings, isRepublish, maps: [LOCATED_MAP] });

        const [snapshot] = await readUploadedMaps();
        expect(snapshot!.config.layers[0]!.spreadsStackedPoints).toBe(true);
        expect(snapshot!.layers[0]!.featureCollection.features).toMatchObject(
          Array.from({ length: 2 }, () => {
            return {
              geometry: { type: "Point", coordinates: [...FIRST_POSITION] },
              properties: { street: "123 Main St", location_match: "address" },
            };
          }),
        );
        expect(_clickFirstPublishedPoint(snapshot!)?.rows).toEqual([
          { name: "street", value: "123 Main St" },
          { name: "location_match", value: "address" },
        ]);
        expect(mocks.uploadDataset).not.toHaveBeenCalled();
      });
      expect(LOCATED_MAP.config).toEqual(savedConfig);
    },
  );

  it.each([
    ...PUBLICATIONS.map((publication) => {
      return { ...publication, popup: "lists one field", map: LOCATED_MAP };
    }),
    // A limited policy refuses a popup that shows every field.
    ...PUBLICATIONS.filter(({ policy }) => {
      return policy === "default";
    }).map((publication) => {
      return {
        ...publication,
        popup: "shows every field",
        map: ALL_FIELDS_MAP,
      };
    }),
  ])(
    "uploads no catalog column ID when the popup $popup on $kind under the $policy policy",
    async ({ settings, isRepublish, map }) => {
      mocks.map.mockResolvedValue(map);
      await withLocatedDuckDb(async () => {
        await publishPage({ settings, isRepublish, maps: [map] });

        const body: Blob = mocks.uploadMapObject.mock.calls[0]![1];
        const text = await body.text();
        expect(text).toContain("location_match");
        expect(
          LOCATED_CATALOG_COLUMN_IDS.filter((id) => {
            return text.includes(id);
          }),
        ).toEqual([]);
      });
    },
  );

  // A limited policy that lists the gone column refuses the page itself.
  it.each(
    POLICIES.filter(({ policy }) => {
      return policy === "default";
    }),
  )(
    "publishes a page whose only located layer is hidden and lost an address column under the $policy policy",
    async ({ settings }) => {
      const hiddenMap: AvaMap.T = {
        ...LOCATED_MAP,
        config: {
          ...LOCATED_MAP.config,
          layers: [{ ...LOCATED_LAYER, isVisible: false }],
        },
      };
      mocks.map.mockResolvedValue(hiddenMap);
      mocks.columns.mockResolvedValue(
        COLUMNS.filter(({ id }) => {
          return id !== LOCATED_STREET_COLUMN_ID;
        }),
      );
      await withLocatedDuckDb(async () => {
        await publishPage({ settings, maps: [hiddenMap] });
      });

      expect(mocks.uploadMapObject).toHaveBeenCalledOnce();
      expect(mocks.commit).toHaveBeenCalledOnce();
    },
  );

  it.each(PUBLICATIONS)(
    "publishes a popup that shows no fields as empty on $kind under the $policy policy",
    async ({ settings, isRepublish }) => {
      mocks.map.mockResolvedValue(EMPTY_POPUP_MAP);
      const savedConfig = structuredClone(EMPTY_POPUP_MAP.config);
      await withLocatedDuckDb(async () => {
        await publishPage({ settings, isRepublish, maps: [EMPTY_POPUP_MAP] });

        const [snapshot] = await readUploadedMaps();
        const [layer] = snapshot!.config.layers;
        expect(layer!.popup.columnIds).toEqual([]);
        expect(layer!.spreadsStackedPoints).toBe(true);
        expect(
          snapshot!.layers[0]!.featureCollection.features.map(
            ({ properties }) => {
              return properties;
            },
          ),
        ).toEqual([{}, {}]);
        expect(_clickFirstPublishedPoint(snapshot!)?.rows).toEqual([]);
      });
      expect(EMPTY_POPUP_MAP.config).toEqual(savedConfig);
    },
  );

  it.each(POLICIES)(
    "publishes a map with no points once no address is found under the $policy policy",
    async ({ settings }) => {
      mocks.foundLocations.mockResolvedValue([]);
      await withLocatedDuckDb(async () => {
        await publishPage({
          settings,
          maps: [VIRTUAL_MAP, LOCATED_MAP],
          chartDatasetIds: [VIRTUAL_DATASET_ID],
        });

        const snapshots = await readUploadedMaps();
        expect(
          snapshots.map(({ layers }) => {
            return layers[0]!.featureCollection.features;
          }),
        ).toEqual([[], []]);
        expect(mocks.uploadDataset).toHaveBeenCalledOnce();
      });
    },
  );

  it("blocks a page that holds the match column back, adding it nowhere", async () => {
    const columns = ["street", "status", "latitude", "longitude"];
    const settings: PublishSettings.T = {
      version: 1,
      slices: {
        [LOCATED_DATASET_ID]: { mode: "custom", columns, rowFilters: [] },
      },
    };
    await withLocatedDuckDb(async () => {
      await expect(
        publishPage({
          settings,
          maps: [LOCATED_MAP],
          chartDatasetIds: [LOCATED_DATASET_ID],
        }),
      ).rejects.toMatchObject({
        blockers: [
          {
            kind: "map_shows_held_back_data",
            reason: "columns",
            columnNames: ["location_match"],
          },
        ],
      });
    });

    expect(mocks.claim).not.toHaveBeenCalled();
    expect(mocks.uploadDataset).not.toHaveBeenCalled();
    expect(mocks.uploadMapObject).not.toHaveBeenCalled();
    expect(columns).not.toContain("location_match");
  });

  it.each([
    {
      policy: "default",
      settings: POLICIES[0]!.settings,
      columns: ["street"],
    },
    {
      policy: "limited",
      settings: LIMITED_SETTINGS,
      columns: ["street", "status", "latitude", "longitude", "location_match"],
    },
  ])(
    "uploads only the chart's columns beside a map of the same dataset under the $policy policy",
    async ({ settings, columns }) => {
      await withLocatedDuckDb(async () => {
        await publishPage({
          settings,
          maps: [LOCATED_MAP],
          chartDatasetIds: [LOCATED_DATASET_ID],
        });

        const uploaded = await readUploadedColumns(LOCATED_DATASET_ID);
        expect(uploaded.toSorted()).toEqual(columns.toSorted());
      });
    },
  );

  it("captures the match column once, for the map it was planned with", async () => {
    await withLocatedDuckDb(async () => {
      await publishPage({ settings: LIMITED_SETTINGS, maps: [LOCATED_MAP] });
    });

    expect(mocks.map).toHaveBeenCalledOnce();
    expect(
      LOCATED_MAP.config.layers[0]!.source.queryColumns.some(
        ({ baseColumn }) => {
          return baseColumn.id === LOCATED_MATCH_COLUMN_ID;
        },
      ),
    ).toBe(false);
  });
});
