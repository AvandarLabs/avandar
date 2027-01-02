/**
 * Publishing two charts that read one located upload, the second through two
 * saved queries, when the upload's locations are read again between them. Both
 * charts publish while the answer stays the same, and neither does otherwise.
 */

import "fake-indexeddb/auto";
import { propEq } from "@avandar/utils";
import { i18n } from "@lingui/core";
import { QueryObserver } from "@tanstack/react-query";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  _readUploadedRows,
  _resetPublicationState,
  _withNativeDuckDb,
  DEFAULT_SETTINGS,
  LIMITED_VIRTUAL_SETTINGS,
  OUTER_ID,
} from "@/clients/__tests__/dashboardLocatedPublication.fixtures";
import { locatedPublicationMocks as mocks } from "@/clients/__tests__/dashboardLocatedPublication.mocks";
import { _publish } from "@/clients/__tests__/dashboardLocatedPublication.publish.fixtures";
import { PREVIOUS_REVISION } from "@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionConstants";
import {
  LOCATED_DATASET_ID,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { captureCatalogTestTicket } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { getScopeDependencies } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeState";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { LocationSnapshotObsoleteError } from "@/clients/qetl/QueryMediator/locationSnapshotObsolete";
import * as settleQueryAttempt from "@/clients/qetl/QueryMediator/QueryAttempt/settleQueryAttempt";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { CatalogQuery } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";

const READ_AT = Date.parse("2026-12-20T12:00:00.000Z");
/** When locations read at `READ_AT` are read again. */
const EXPIRES_AT = READ_AT + 360_000;
/** Longer than reading the first chart's rows takes. */
const FIRST_CHART_TIMEOUT_MS = 3_000;

/** The upload's rows with their locations. Only the first has a match. */
const LOCATED_ROWS = [
  {
    row_id: 1,
    street: "123 Main St",
    city: "Bogota",
    latitude: 4.6097,
    longitude: -74.0817,
    location_match: "address",
  },
  {
    row_id: 2,
    street: "456 Oak Ave",
    city: "Lima",
    latitude: null,
    longitude: null,
    location_match: null,
  },
];
const LIMITED_ROWS = [
  { row_id: 1, latitude: 4.6097 },
  { row_id: 2, latitude: null },
];

type Publication = Readonly<{
  settings: PublishSettings.T;
  isRepublish: boolean;
  /** The rows published for the chart over the saved queries. */
  outerRows: ReadonlyArray<Record<string, unknown>>;
}>;

const PUBLICATIONS: Array<[string, Publication]> = [false, true].flatMap(
  (isRepublish): Array<[string, Publication]> => {
    const action = isRepublish ? "republish" : "first publish";
    return [
      [
        `an unlimited ${action}`,
        { settings: DEFAULT_SETTINGS, isRepublish, outerRows: LOCATED_ROWS },
      ],
      [
        `a limited ${action}`,
        {
          settings: LIMITED_VIRTUAL_SETTINGS,
          isRepublish,
          outerRows: LIMITED_ROWS,
        },
      ],
    ];
  },
);

let now: number;

/** Has the server answer with new copies of the match, with these changes. */
function _serveMatch(changes: Readonly<Partial<GeocodedAddress.T>>): void {
  const answer = mocks.foundLocations.getMockImplementation()!;
  mocks.foundLocations.mockImplementation(async (params: unknown) => {
    const rows: GeocodedAddress.T[] = await answer(params);
    return rows.map((row) => {
      return { ...row, ...changes };
    });
  });
}

/** Has the server answer with settings that differ only in when they saved. */
function _serveResavedSettings(): void {
  mocks.locationSettings.mockImplementation(
    async ({ datasetId }: { datasetId: Dataset.Id }) => {
      return datasetId === LOCATED_DATASET_ID
        ? makeLocationSettingsForTest({ updatedAt: "2026-12-20T11:00:00.000Z" })
        : undefined;
    },
  );
}

async function _expireLocations(): Promise<void> {
  now = EXPIRES_AT;
}

/** Mounts a reader of one location query, as a page does, and refetches it. */
async function _refetchOnPage<Data>(query: CatalogQuery<Data>): Promise<void> {
  CatalogReads.setDependenciesForTest({
    getDatasetById: async ({ id }) => {
      const datasets: Dataset.T[] = await mocks.datasets();
      return datasets.find(propEq("id", id));
    },
  });
  const observer = new QueryObserver(getScopeDependencies().queryClient, query);
  const unsubscribe = observer.subscribe(() => {});
  try {
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().fetchStatus).toBe("idle");
    });
    await observer.refetch({ throwOnError: true });
  } finally {
    unsubscribe();
  }
}

async function _refetchMatchesOnPage(): Promise<void> {
  await _refetchOnPage(CatalogReads.getFoundLocationsQuery(LOCATED_DATASET_ID));
}

/** Reads the located dataset's settings and matches into the cache. */
async function _warmLocations(): Promise<void> {
  const ticket = captureCatalogTestTicket(LOCATED_DATASET_ID);
  const { binding } = await CatalogReads.readGeocodingBindingWithProof(ticket);
  await CatalogReads.readFoundLocationsWithProof(ticket, binding);
}

/**
 * Has the next publication run `change` once the first chart's rows are read
 * and its source check handed over, and before the second chart reads any.
 * Returns the spy on every read of found locations it makes.
 */
function _changeBetweenCharts(change: () => Promise<void>) {
  const foundReads = vi.spyOn(CatalogReads, "readFoundLocationsWithProof");
  const commits = vi.spyOn(settleQueryAttempt, "commitQueryAttempt");
  const readSavedQuery = mocks.virtualDataset.getMockImplementation()!;
  mocks.virtualDataset.mockImplementationOnce(async (filters) => {
    const savedQuery = await readSavedQuery(filters);
    expect(savedQuery.datasetId).toBe(OUTER_ID);
    await vi.waitFor(
      () => {
        expect(commits.mock.settledResults[0]?.type).toBe("fulfilled");
      },
      { timeout: FIRST_CHART_TIMEOUT_MS },
    );
    const { queryOptions } = commits.mock.calls[0]![0];
    expect(queryOptions.rawSql).toContain(LOCATED_DATASET_ID);
    expect(queryOptions.onLocationSourcesRead).toBeDefined();
    expect(foundReads).toHaveBeenCalledTimes(1);
    const { proof } = await foundReads.mock.results[0]!.value;
    expect(LocationSnapshots.isConsumptionProofCurrent(proof!)).toBe(true);
    expect(mocks.claim).toHaveBeenCalledTimes(1);
    expect(mocks.uploadDataset).not.toHaveBeenCalled();
    await change();
    return savedQuery;
  });
  return foundReads;
}

/**
 * Publishes both charts, starting just before the locations they read expire.
 */
async function _publishBothCharts(publication: Publication): Promise<void> {
  now = EXPIRES_AT - 1;
  await _publish({
    settings: publication.settings,
    isRepublish: publication.isRepublish,
    datasetIds: [LOCATED_DATASET_ID, OUTER_ID],
  });
}

function _expectBothChartsReadSource(
  foundReads: ReturnType<typeof _changeBetweenCharts>,
): void {
  const readIds = foundReads.mock.calls.map(([ticket]) => {
    return ticket.datasetId;
  });
  expect(readIds).toEqual([LOCATED_DATASET_ID, LOCATED_DATASET_ID]);
}

beforeAll(() => {
  i18n.load("en", {});
  i18n.activate("en");
});

beforeEach(async () => {
  await _resetPublicationState();
  now = READ_AT;
  vi.spyOn(Date, "now").mockImplementation(() => {
    return now;
  });
  _serveMatch({});
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  AvaQueryClient.clear();
  await AvaDexie.DB.delete();
});

describe.each(PUBLICATIONS)("%s of two charts", (_name, publication) => {
  it.each<[string, () => Promise<void>, number]>([
    ["their locations are read once", async () => {}, 1],
    ["equal locations are read again at expiry", _expireLocations, 2],
    ["a page refetches equal locations", _refetchMatchesOnPage, 2],
  ])(
    "uploads each chart's rows once when %s",
    async (_event, change, requestCount) => {
      await _withNativeDuckDb(async () => {
        await _warmLocations();
        const foundReads = _changeBetweenCharts(change);

        await _publishBothCharts(publication);

        _expectBothChartsReadSource(foundReads);
        expect(mocks.foundLocations).toHaveBeenCalledTimes(requestCount);
        const uploadedIds = mocks.uploadDataset.mock.calls.map(([file]) => {
          return file.datasetId;
        });
        expect(uploadedIds.sort()).toEqual(
          [LOCATED_DATASET_ID, OUTER_ID].sort(),
        );
        const locatedRows = await _readUploadedRows({
          datasetId: LOCATED_DATASET_ID,
          fileName: "located.parquet",
        });
        const outerRows = await _readUploadedRows({
          datasetId: OUTER_ID,
          fileName: "outer.parquet",
        });
        expect(locatedRows).toEqual(LOCATED_ROWS);
        expect(outerRows).toEqual(publication.outerRows);
        expect(mocks.uploadMap).not.toHaveBeenCalled();
        expect(mocks.claim).toHaveBeenCalledTimes(1);
        expect(mocks.commit).toHaveBeenCalledTimes(1);
        expect(mocks.abort).not.toHaveBeenCalled();
      });
    },
  );

  it.each<[string, () => Promise<void>]>([
    [
      "a match moved by expiry",
      async () => {
        _serveMatch({ latitude: 41 });
        await _expireLocations();
      },
    ],
    [
      "the settings were saved again by expiry",
      async () => {
        _serveResavedSettings();
        await _expireLocations();
      },
    ],
    [
      "a page refetches a match that moved",
      async () => {
        _serveMatch({ latitude: 41 });
        await _refetchMatchesOnPage();
      },
    ],
    [
      "a page refetches settings that were saved again",
      async () => {
        _serveResavedSettings();
        await _refetchOnPage(
          CatalogReads.getGeocodingBindingQuery(LOCATED_DATASET_ID),
        );
        await _refetchMatchesOnPage();
      },
    ],
    [
      "equal locations are invalidated",
      async () => {
        const { queryKey } =
          CatalogReads.getFoundLocationsQuery(LOCATED_DATASET_ID);
        await getScopeDependencies().queryClient.invalidateQueries({
          queryKey,
        });
      },
    ],
  ])(
    "uploads nothing and keeps the prior revision when %s",
    async (_event, change) => {
      await _withNativeDuckDb(async () => {
        await _warmLocations();
        const foundReads = _changeBetweenCharts(change);

        await expect(_publishBothCharts(publication)).rejects.toBeInstanceOf(
          LocationSnapshotObsoleteError,
        );

        _expectBothChartsReadSource(foundReads);
        expect(mocks.uploadDataset).not.toHaveBeenCalled();
        expect(mocks.uploadMap).not.toHaveBeenCalled();
        expect(mocks.reconcile).not.toHaveBeenCalled();
        expect(mocks.commit).not.toHaveBeenCalled();
        expect(mocks.claim).toHaveBeenCalledTimes(1);
        expect(mocks.abort).toHaveBeenCalledTimes(1);
        const [{ dashboard }] = mocks.abort.mock.calls[0]!;
        expect(dashboard.snapshotRevision).toBe(
          publication.isRepublish ? PREVIOUS_REVISION : undefined,
        );
      });
    },
  );
});
