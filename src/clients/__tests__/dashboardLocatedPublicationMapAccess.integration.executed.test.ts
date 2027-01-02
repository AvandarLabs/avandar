/**
 * Publishing a dashboard whose map reads a located dataset, when access ends
 * before the publish does: no map is uploaded after that, and nothing is
 * committed.
 */

import "fake-indexeddb/auto";
import { i18n } from "@lingui/core";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  _changeBefore,
  _endAccess,
  _expectStopped,
  _removeMembership,
  LIMITS,
  STATUSES,
} from "@/clients/__tests__/dashboardLocatedPublication.access.fixtures";
import {
  _resetPublicationState,
  _withNativeDuckDb,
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
import {
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";

/** The map reads the located dataset, and the chart only the sibling. */
const DASHBOARDS = [
  { dashboard: "a map-only dashboard", datasetIds: [] },
  { dashboard: "a map-and-chart dashboard", datasetIds: [SIBLING_ID] },
] as const;

const PUBLICATIONS = DASHBOARDS.flatMap((dashboardCase) => {
  return LIMITS.map((limitsCase) => {
    return { ...dashboardCase, ...limitsCase };
  });
});

const REFUSED_PUBLICATIONS = PUBLICATIONS.flatMap((publication) => {
  return STATUSES.map((status) => {
    return { ...publication, status };
  });
});

beforeAll(() => {
  i18n.load("en", {});
  i18n.activate("en");
});

beforeEach(async () => {
  await _resetPublicationState();
  _saveMapOver(LOCATED_DATASET_ID);
});

afterAll(async () => {
  AvaQueryClient.clear();
  await AvaDexie.DB.delete();
});

describe("access that ends while the publish loads its inputs", () => {
  it.each(REFUSED_PUBLICATIONS)(
    "uploads nothing of $dashboard $limits when a server read is answered $status once",
    async ({ datasetIds, settings, status }) => {
      await _withNativeDuckDb(async () => {
        const change = _changeBefore("map", () => {
          return _endAccess({ datasetId: LOCATED_DATASET_ID, status });
        });

        await _expectStopped(
          _publish({ settings, datasetIds, mapIds: [MAP_ID] }),
        );

        expect(change).toHaveBeenCalledTimes(1);
        expect(mocks.uploadDataset).not.toHaveBeenCalled();
        expect(mocks.uploadMap).not.toHaveBeenCalled();
      });
    },
  );

  it.each(PUBLICATIONS)(
    "uploads nothing of $dashboard $limits when the workspace list once lacks the workspace",
    async ({ datasetIds, settings }) => {
      await _withNativeDuckDb(async () => {
        const change = _changeBefore("map", _removeMembership);

        await _expectStopped(
          _publish({ settings, datasetIds, mapIds: [MAP_ID] }),
        );

        expect(change).toHaveBeenCalledTimes(1);
        expect(mocks.uploadDataset).not.toHaveBeenCalled();
        expect(mocks.uploadMap).not.toHaveBeenCalled();
      });
    },
  );
});

describe("access that ends while a map is published", () => {
  it.each(
    LIMITS.flatMap((limitsCase) => {
      return STATUSES.map((status) => {
        return { ...limitsCase, status };
      });
    }),
  )(
    "uploads no map $limits when a server read is answered $status while the map is compiled",
    async ({ settings, status }) => {
      await _withNativeDuckDb(async () => {
        const change = _changeBefore("mapSalt", () => {
          return _endAccess({ datasetId: LOCATED_DATASET_ID, status });
        });

        await _expectStopped(
          _publish({ settings, datasetIds: [], mapIds: [MAP_ID] }),
        );

        expect(change).toHaveBeenCalledTimes(1);
        expect(mocks.uploadMap).not.toHaveBeenCalled();
      });
    },
  );

  it.each(REFUSED_PUBLICATIONS)(
    "uploads nothing of $dashboard $limits when a server read is answered $status after the map is compiled",
    async ({ datasetIds, settings, status }) => {
      await _withNativeDuckDb(async () => {
        const change = _changeBefore("claim", () => {
          return _endAccess({ datasetId: LOCATED_DATASET_ID, status });
        });

        await _expectStopped(
          _publish({ settings, datasetIds, mapIds: [MAP_ID] }),
        );

        expect(change).toHaveBeenCalledTimes(1);
        expect(mocks.uploadDataset).not.toHaveBeenCalled();
        expect(mocks.uploadMap).not.toHaveBeenCalled();
      });
    },
  );

  it.each(
    LIMITS.flatMap((limitsCase) => {
      return [
        { ended: "the session", datasetId: SIBLING_ID, status: 401 as const },
        {
          ended: "the dataset only the map reads",
          datasetId: LOCATED_DATASET_ID,
          status: 403 as const,
        },
        {
          ended: "the charted dataset",
          datasetId: SIBLING_ID,
          status: 403 as const,
        },
      ].map((endedCase) => {
        return { ...limitsCase, ...endedCase };
      });
    }),
  )(
    "uploads no map $limits when access to $ended ends while the chart's file uploads",
    async ({ datasetId, settings, status }) => {
      await _withNativeDuckDb(async () => {
        _changeBefore("uploadDataset", () => {
          return _endAccess({ datasetId, status });
        });

        await _expectStopped(
          _publish({ settings, datasetIds: [SIBLING_ID], mapIds: [MAP_ID] }),
        );

        expect(mocks.uploadDataset).toHaveBeenCalledTimes(1);
        expect(mocks.uploadMap).not.toHaveBeenCalled();
      });
    },
  );

  it.each(
    LIMITS.flatMap((limitsCase) => {
      return [
        { refused: "the saved query", datasetId: MIDDLE_ID },
        { refused: "the source it reads", datasetId: LOCATED_DATASET_ID },
      ].map((refusedCase) => {
        return { ...limitsCase, ...refusedCase };
      });
    }),
  )(
    "uploads no map of a saved query $limits when access to $refused ends",
    async ({ datasetId, settings }) => {
      await _withNativeDuckDb(async () => {
        _saveMapOver(MIDDLE_ID);
        _changeBefore("claim", () => {
          return _endAccess({ datasetId, status: 403 });
        });

        await _expectStopped(
          _publish({ settings, datasetIds: [], mapIds: [MAP_ID] }),
        );

        expect(mocks.uploadMap).not.toHaveBeenCalled();
      });
    },
  );

  it.each(REFUSED_PUBLICATIONS)(
    "does not commit $dashboard $limits when a server read is answered $status while the map uploads",
    async ({ datasetIds, settings, status }) => {
      await _withNativeDuckDb(async () => {
        _changeBefore("uploadMap", () => {
          return _endAccess({ datasetId: LOCATED_DATASET_ID, status });
        });

        await _expectStopped(
          _publish({ settings, datasetIds, mapIds: [MAP_ID] }),
        );

        expect(mocks.uploadMap).toHaveBeenCalledTimes(1);
      });
    },
  );
});

describe("access that holds while a map is published", () => {
  it.each(
    PUBLICATIONS.flatMap((publication) => {
      return [
        { ...publication, moment: "while its inputs load", step: "map" },
        { ...publication, moment: "before it is claimed", step: "claim" },
      ] as const;
    }),
  )(
    "publishes $dashboard $limits across a token refresh of the same session $moment",
    async ({ datasetIds, settings, step }) => {
      await _withNativeDuckDb(async () => {
        const generation = LocationReadScope.getSessionGeneration();
        _changeBefore(step, async () => {
          LocationReadScope.onAuthChange("TOKEN_REFRESHED", LOCATED_USER_ID);
        });

        await _publish({ settings, datasetIds, mapIds: [MAP_ID] });

        expect(LocationReadScope.getSessionGeneration()).toBe(generation);
        expect(mocks.uploadDataset).toHaveBeenCalledTimes(datasetIds.length);
        expect(mocks.uploadMap).toHaveBeenCalledTimes(1);
        const { features } =
          mocks.uploadMap.mock.calls[0]![0].snapshot.layers[0]
            .featureCollection;
        expect(features).toMatchObject([
          { geometry: { type: "Point", coordinates: [-74.0817, 4.6097] } },
        ]);
        expect(mocks.commit).toHaveBeenCalledTimes(1);
        expect(mocks.abort).not.toHaveBeenCalled();
      });
    },
  );

  it.each(
    LIMITS.flatMap((limitsCase) => {
      return [
        { ...limitsCase, moment: "while its inputs load", step: "map" },
        { ...limitsCase, moment: "before it is claimed", step: "claim" },
      ] as const;
    }),
  )(
    "publishes a map $limits when only a dataset it does not read loses access $moment",
    async ({ settings, step }) => {
      await _withNativeDuckDb(async () => {
        _changeBefore(step, () => {
          return _endAccess({ datasetId: OUTER_ID, status: 403 });
        });

        await _publish({ settings, datasetIds: [], mapIds: [MAP_ID] });

        expect(mocks.uploadMap).toHaveBeenCalledTimes(1);
        expect(mocks.commit).toHaveBeenCalledTimes(1);
      });
    },
  );
});
