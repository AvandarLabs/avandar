/**
 * Publishing a dashboard whose chart shows a saved query, when access to a
 * source that only the saved query reads ends at any point of the publish:
 * nothing more is uploaded, and nothing is committed.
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
  _changeBefore,
  _endAccess,
  _expectStopped,
  _removeMembership,
  LIMITS,
  STATUSES,
} from "@/clients/__tests__/dashboardLocatedPublication.access.fixtures";
import {
  _readUploadedRows,
  _resetPublicationState,
  _withNativeDuckDb,
  DEFAULT_SETTINGS,
  harness,
  MIDDLE_ID,
  OUTER_ID,
  SIBLING_ID,
} from "@/clients/__tests__/dashboardLocatedPublication.fixtures";
import {
  _saveMapOver,
  MAP_ID,
} from "@/clients/__tests__/dashboardLocatedPublication.maps.fixtures";
import { locatedPublicationMocks as mocks } from "@/clients/__tests__/dashboardLocatedPublication.mocks";
import { _publish } from "@/clients/__tests__/dashboardLocatedPublication.publish.fixtures";
import { COPIED_SIBLING_SETTINGS } from "@/clients/__tests__/dashboardLocatedPublication.sourceChange.fixtures";
import {
  FOUND_LOCATION_ID,
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
  makeFoundLocationForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { getScopeDependencies } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeState";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";

/** Each charted saved query, and a source that no chart shows. */
const SOURCES = [
  {
    source: "the source a charted saved query reads",
    chartedId: MIDDLE_ID,
    sourceId: LOCATED_DATASET_ID,
  },
  {
    source: "the saved query a charted one reads",
    chartedId: OUTER_ID,
    sourceId: MIDDLE_ID,
  },
  {
    source: "the source of a saved query nested under the charted one",
    chartedId: OUTER_ID,
    sourceId: LOCATED_DATASET_ID,
  },
] as const;

const REFUSED_PUBLICATIONS = LIMITS.flatMap((limitsCase) => {
  return STATUSES.map((status) => {
    return { ...limitsCase, status };
  });
});

const REFUSED_SOURCES = SOURCES.flatMap((sourceCase) => {
  return REFUSED_PUBLICATIONS.map((publication) => {
    return { ...sourceCase, ...publication };
  });
});

beforeAll(() => {
  i18n.load("en", {});
  i18n.activate("en");
});

beforeEach(_resetPublicationState);

afterAll(async () => {
  AvaQueryClient.clear();
  await AvaDexie.DB.delete();
});

/** Runs `change` once, after the SQL that reads a chart's rows has run. */
function _changeAfterChartSql(change: () => Promise<void>) {
  const changeOnce = vi.fn(change);
  const { runRawQuery } = harness;
  mocks.harness.current = {
    ...harness,
    runRawQuery: async (sql, options) => {
      const result = await runRawQuery(sql, options);
      if (sql.includes("_ava_slice") && changeOnce.mock.calls.length === 0) {
        await changeOnce();
      }
      return result;
    },
  };
  return changeOnce;
}

/** Moves one found location by hand, which ends no access. */
async function _editFoundLocation(): Promise<void> {
  mocks.foundLocations.mockResolvedValue([
    makeFoundLocationForTest({
      id: FOUND_LOCATION_ID,
      latitude: 41,
      longitude: -74,
      source: "manual",
      precision: undefined,
      matchedLevel: undefined,
      confidence: undefined,
      updatedAt: "2026-12-20T12:00:00.000Z",
    }),
  ]);
  await getScopeDependencies().queryClient.invalidateQueries({
    queryKey: ["GeocodedAddressClient"],
  });
}

/** Points before any chart's rows, and so their sources, are read. */
const STEPS_BEFORE_ROWS = [
  { moment: "before the columns are read", step: "columns" },
  { moment: "before the publish is claimed", step: "claim" },
] as const;

describe("access that ends before a chart's rows are read", () => {
  it.each(
    REFUSED_SOURCES.flatMap((refusedCase) => {
      return STEPS_BEFORE_ROWS.map((stepCase) => {
        return { ...refusedCase, ...stepCase };
      });
    }),
  )(
    "uploads nothing $limits when a read of $source is answered $status once $moment",
    async ({ chartedId, settings, sourceId, status, step }) => {
      await _withNativeDuckDb(async () => {
        const change = _changeBefore(step, () => {
          return _endAccess({ datasetId: sourceId, status });
        });

        await _expectStopped(_publish({ settings, datasetIds: [chartedId] }));

        expect(change).toHaveBeenCalledTimes(1);
        expect(mocks.uploadDataset).not.toHaveBeenCalled();
      });
    },
  );

  it.each([
    { chart: "a saved query", chartedId: OUTER_ID },
    { chart: "a copied file", chartedId: SIBLING_ID },
  ] as const)(
    "uploads nothing of $chart when the workspace list once lacks the workspace",
    async ({ chartedId }) => {
      await _withNativeDuckDb(async () => {
        const change = _changeBefore("claim", _removeMembership);

        await _expectStopped(
          _publish({
            settings: COPIED_SIBLING_SETTINGS,
            datasetIds: [chartedId],
          }),
        );

        expect(change).toHaveBeenCalledTimes(1);
        expect(mocks.uploadDataset).not.toHaveBeenCalled();
      });
    },
  );
});

describe("access that ends after a chart's SQL ran", () => {
  it.each(
    SOURCES.flatMap((sourceCase) => {
      return STATUSES.map((status) => {
        return { ...sourceCase, status };
      });
    }),
  )(
    "uploads and commits nothing without limits when a read of $source is answered $status",
    async ({ chartedId, sourceId, status }) => {
      await _withNativeDuckDb(async () => {
        const change = _changeAfterChartSql(() => {
          return _endAccess({ datasetId: sourceId, status });
        });

        await _expectStopped(
          _publish({ settings: DEFAULT_SETTINGS, datasetIds: [chartedId] }),
        );

        expect(change).toHaveBeenCalledTimes(1);
        expect(mocks.uploadDataset).not.toHaveBeenCalled();
      });
    },
  );
});

describe("access that ends after a chart's file started uploading", () => {
  it.each(REFUSED_SOURCES)(
    "does not commit $limits when a read of $source is answered $status while the file uploads",
    async ({ chartedId, settings, sourceId, status }) => {
      await _withNativeDuckDb(async () => {
        const change = _changeBefore("uploadDataset", () => {
          return _endAccess({ datasetId: sourceId, status });
        });

        await _expectStopped(_publish({ settings, datasetIds: [chartedId] }));

        expect(change).toHaveBeenCalledTimes(1);
        expect(mocks.uploadDataset).toHaveBeenCalledTimes(1);
      });
    },
  );

  it.each(REFUSED_SOURCES)(
    "does not commit $limits when a read of $source is answered $status after the files are uploaded",
    async ({ chartedId, settings, sourceId, status }) => {
      await _withNativeDuckDb(async () => {
        const change = _changeBefore("reconcile", () => {
          return _endAccess({ datasetId: sourceId, status });
        });

        await _expectStopped(
          _publish({ settings, datasetIds: [chartedId, SIBLING_ID] }),
        );

        expect(change).toHaveBeenCalledTimes(1);
      });
    },
  );

  // The map reads the located dataset itself, and only the charted saved query
  // reads the middle one.
  it.each(REFUSED_PUBLICATIONS)(
    "uploads no map $limits when a source the map does not read is answered $status while the chart's file uploads",
    async ({ settings, status }) => {
      await _withNativeDuckDb(async () => {
        _saveMapOver(LOCATED_DATASET_ID);
        const change = _changeBefore("uploadDataset", () => {
          return _endAccess({ datasetId: MIDDLE_ID, status });
        });

        await _expectStopped(
          _publish({ settings, datasetIds: [OUTER_ID], mapIds: [MAP_ID] }),
        );

        expect(change).toHaveBeenCalledTimes(1);
        expect(mocks.uploadDataset).toHaveBeenCalledTimes(1);
        expect(mocks.uploadMap).not.toHaveBeenCalled();
      });
    },
  );
});

describe("access that holds before a chart's rows are read", () => {
  it.each(
    LIMITS.flatMap((limitsCase) => {
      return [
        {
          event: "the same session's token is refreshed",
          change: async () => {
            LocationReadScope.onAuthChange("TOKEN_REFRESHED", LOCATED_USER_ID);
          },
        },
        {
          event: "a dataset the dashboard does not read loses access",
          change: () => {
            return _endAccess({ datasetId: SIBLING_ID, status: 403 });
          },
        },
      ].map((eventCase) => {
        return { ...limitsCase, ...eventCase };
      });
    }),
  )("publishes $limits when $event", async ({ change, settings }) => {
    await _withNativeDuckDb(async () => {
      const changeOnce = _changeBefore("columns", change);

      await _publish({ settings, datasetIds: [OUTER_ID] });

      expect(changeOnce).toHaveBeenCalledTimes(1);
      expect(mocks.uploadDataset).toHaveBeenCalledTimes(1);
      expect(mocks.commit).toHaveBeenCalledTimes(1);
    });
  });
});

describe("access that holds after a chart's file started uploading", () => {
  it.each(
    LIMITS.flatMap((limitsCase) => {
      return [
        {
          event: "the same session's token is refreshed",
          change: async () => {
            LocationReadScope.onAuthChange("TOKEN_REFRESHED", LOCATED_USER_ID);
          },
        },
        {
          event: "a dataset the dashboard does not read loses access",
          change: () => {
            return _endAccess({ datasetId: SIBLING_ID, status: 403 });
          },
        },
        {
          event: "a location it already read is edited",
          change: _editFoundLocation,
        },
      ].map((eventCase) => {
        return { ...limitsCase, ...eventCase };
      });
    }),
  )("publishes $limits when $event", async ({ change, settings }) => {
    await _withNativeDuckDb(async () => {
      const changeOnce = _changeBefore("uploadDataset", change);

      await _publish({ settings, datasetIds: [OUTER_ID] });

      expect(changeOnce).toHaveBeenCalledTimes(1);
      expect(mocks.uploadDataset).toHaveBeenCalledTimes(1);
      expect(mocks.commit).toHaveBeenCalledTimes(1);
      expect(mocks.abort).not.toHaveBeenCalled();
      const rows = await _readUploadedRows({ datasetId: OUTER_ID });
      expect(rows[0]).toMatchObject({ latitude: 4.6097, longitude: -74.0817 });
    });
  });
});
