/**
 * Publishing maps of a located dataset while a location source fails or
 * changes: nothing may reach public storage.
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
  FAST_DATASET_ID,
  LOCATED_MAP,
  POLICIES,
  SLOW_DATASET_ID,
  VIRTUAL_DATASET_ID,
  VIRTUAL_MAP,
} from "@/clients/__tests__/dashboardMapPublication.located.data";
import {
  breakFoundLocations,
  editFoundLocation,
  editLocationSettings,
  publishPage,
  readUploadedMaps,
  resetLocatedMapPublication,
  withLocatedDuckDb,
} from "@/clients/__tests__/dashboardMapPublication.located.fixtures";
import { locatedMapMocks as mocks } from "@/clients/__tests__/dashboardMapPublication.located.mocks";
import { LOCATED_DATASET_ID } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Mock } from "vitest";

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

/** Runs `change` once, just before `mock` first answers. */
function _beforeFirstCall(
  mock: Mock,
  change: () => Promise<void> | void,
): void {
  const answer = mock.getMockImplementation()!;
  mock.mockImplementationOnce(async (...args: unknown[]) => {
    await change();
    return await answer(...args);
  });
}

function _expectNothingPublished(
  options: Readonly<{ hadClaimed: boolean }>,
): void {
  expect(mocks.uploadDataset).not.toHaveBeenCalled();
  expect(mocks.uploadMapObject).not.toHaveBeenCalled();
  expect(mocks.reconcile).not.toHaveBeenCalled();
  expect(mocks.commit).not.toHaveBeenCalled();
  expect(mocks.claim).toHaveBeenCalledTimes(options.hadClaimed ? 1 : 0);
  expect(mocks.abort).toHaveBeenCalledTimes(options.hadClaimed ? 1 : 0);
}

describe.each(POLICIES)(
  "publishing maps of a changing location source under the $policy policy",
  ({ settings }) => {
    it.each([
      { source: "a virtual dataset", map: VIRTUAL_MAP },
      { source: "the located dataset", map: LOCATED_MAP },
    ])(
      "stops before claiming when the locations under $source cannot be read",
      async ({ map }) => {
        await breakFoundLocations();
        await withLocatedDuckDb(async () => {
          await expect(
            publishPage({
              settings,
              maps: [map],
              chartDatasetIds: [FAST_DATASET_ID],
            }),
          ).rejects.toMatchObject({ name: "IncompleteLocationSourcesError" });
        });
        _expectNothingPublished({ hadClaimed: false });
      },
    );

    it("stops before claiming when the map's dataset is hidden from the publisher", async () => {
      const readDatasets = mocks.datasets.getMockImplementation()!;
      mocks.datasets.mockImplementation(async (filters) => {
        const datasets: readonly Dataset.T[] = await readDatasets(filters);
        return datasets.filter(({ id }) => {
          return id !== LOCATED_DATASET_ID;
        });
      });
      await withLocatedDuckDb(async () => {
        await expect(
          publishPage({ settings, maps: [LOCATED_MAP] }),
        ).rejects.toThrow();
      });
      _expectNothingPublished({ hadClaimed: false });
    });

    it("stops before claiming when a location changes while a second map compiles", async () => {
      // The salt is read once per map, as its compilation starts.
      mocks.jitterSalt
        .mockResolvedValueOnce("map-salt")
        .mockImplementationOnce(async () => {
          await editFoundLocation();
          return "map-salt";
        });
      await withLocatedDuckDb(async () => {
        await expect(
          publishPage({ settings, maps: [VIRTUAL_MAP, LOCATED_MAP] }),
        ).rejects.toMatchObject({ name: "LocationSnapshotObsoleteError" });
      });
      expect(mocks.jitterSalt).toHaveBeenCalledTimes(2);
      _expectNothingPublished({ hadClaimed: false });
    });

    it.each([
      { change: "its match is edited", applyChange: editFoundLocation },
      {
        change: "its location settings are edited",
        applyChange: editLocationSettings,
      },
      {
        change: "access to it is revoked",
        applyChange: () => {
          LocationReadScope.revoke(LOCATED_DATASET_ID);
        },
      },
    ])(
      "withdraws the claim of a map-only page when $change during the claim",
      async ({ applyChange }) => {
        _beforeFirstCall(mocks.claim, applyChange);
        await withLocatedDuckDb(async () => {
          await expect(
            publishPage({ settings, maps: [LOCATED_MAP] }),
          ).rejects.toThrow();
        });
        _expectNothingPublished({ hadClaimed: true });
      },
    );

    it("uploads no ready dataset when a location changes during a slower read", async () => {
      const readDatasetIds: Dataset.Id[] = [];
      const acquire = mocks.acquireDataset.getMockImplementation()!;
      mocks.acquireDataset.mockImplementation(async (datasetId: Dataset.Id) => {
        if (datasetId === SLOW_DATASET_ID) {
          await vi.waitFor(() => {
            expect(readDatasetIds).toContain(FAST_DATASET_ID);
          });
          await editFoundLocation();
        }
        readDatasetIds.push(datasetId);
        return await acquire(datasetId);
      });
      await withLocatedDuckDb(async () => {
        await expect(
          publishPage({
            settings,
            maps: [VIRTUAL_MAP],
            chartDatasetIds: [FAST_DATASET_ID, SLOW_DATASET_ID],
          }),
        ).rejects.toMatchObject({ name: "LocationSnapshotObsoleteError" });
      });
      expect(readDatasetIds).toContain(SLOW_DATASET_ID);
      _expectNothingPublished({ hadClaimed: true });
    });

    it("uploads nothing when a virtual dataset loses its locations after the map compiled", async () => {
      _beforeFirstCall(mocks.claim, breakFoundLocations);
      await withLocatedDuckDb(async () => {
        await expect(
          publishPage({
            settings,
            maps: [VIRTUAL_MAP],
            chartDatasetIds: [FAST_DATASET_ID, VIRTUAL_DATASET_ID],
          }),
        ).rejects.toMatchObject({ name: "IncompleteLocationSourcesError" });
      });
      _expectNothingPublished({ hadClaimed: true });
    });

    it("uploads neither map nor ready dataset when a later dataset cannot be read", async () => {
      const unreadable = new Error("The file is missing");
      const acquire = mocks.acquireDataset.getMockImplementation()!;
      mocks.acquireDataset.mockImplementation(async (datasetId: Dataset.Id) => {
        if (datasetId === SLOW_DATASET_ID) {
          throw unreadable;
        }
        return await acquire(datasetId);
      });
      await withLocatedDuckDb(async () => {
        await expect(
          publishPage({
            settings,
            maps: [VIRTUAL_MAP],
            chartDatasetIds: [FAST_DATASET_ID, SLOW_DATASET_ID],
          }),
        ).rejects.toThrow("The file is missing");
      });
      _expectNothingPublished({ hadClaimed: true });
    });

    it("publishes the next attempt from its own location checks", async () => {
      _beforeFirstCall(mocks.claim, editFoundLocation);
      await withLocatedDuckDb(async () => {
        const page = { settings, maps: [LOCATED_MAP] };
        await expect(publishPage(page)).rejects.toThrow();

        await publishPage(page);

        await expect(readUploadedMaps()).resolves.toHaveLength(1);
      });
      expect(mocks.commit).toHaveBeenCalledOnce();
    });
  },
);

describe("a page whose location settings change after it was planned", () => {
  it("is refused before it is claimed, even though its map compiles", async () => {
    // The salt is read after the page is planned and before the map's query.
    _beforeFirstCall(mocks.jitterSalt, editLocationSettings);
    await withLocatedDuckDb(async () => {
      await expect(
        publishPage({ settings: POLICIES[1]!.settings, maps: [LOCATED_MAP] }),
      ).rejects.toMatchObject({ name: "LocationSnapshotObsoleteError" });
    });
    _expectNothingPublished({ hadClaimed: false });
  });
});
