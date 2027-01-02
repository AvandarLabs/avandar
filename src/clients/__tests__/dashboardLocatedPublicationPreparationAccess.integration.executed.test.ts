/**
 * Publishing a dashboard over a located dataset, when access ends while the
 * publish reads the dashboard, checks its slug, or reads its stored settings,
 * and is granted again before the data is read: nothing is uploaded, and
 * nothing is committed.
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
import type { Workspace } from "$/models/Workspace/Workspace";

const OTHER_WORKSPACE_ID =
  "11111111-1111-4111-8111-1111111111ff" as Workspace.Id;

/**
 * Each dashboard reads the located dataset: through its map, or through the
 * saved query under the one it charts. `unusedId` is a dataset it never reads.
 */
const DASHBOARDS = [
  {
    dashboard: "a map-only dashboard",
    datasetIds: [],
    mapIds: [MAP_ID],
    unusedId: OUTER_ID,
  },
  {
    dashboard: "a map-and-chart dashboard",
    datasetIds: [SIBLING_ID],
    mapIds: [MAP_ID],
    unusedId: OUTER_ID,
  },
  {
    dashboard: "a dashboard that charts a nested saved query",
    datasetIds: [OUTER_ID],
    mapIds: [],
    unusedId: SIBLING_ID,
  },
] as const;

const STEPS = [
  { moment: "the dashboard is read", step: "dashboard" },
  { moment: "the slug is checked", step: "slug" },
  { moment: "the stored settings are read", step: "publishSettings" },
] as const;

const PUBLICATIONS = DASHBOARDS.flatMap((dashboardCase) => {
  return LIMITS.flatMap((limitsCase) => {
    return STEPS.map((stepCase) => {
      return { ...dashboardCase, ...limitsCase, ...stepCase };
    });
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

describe("access that ends before the publish reads any data", () => {
  it.each(
    PUBLICATIONS.flatMap((publication) => {
      return STATUSES.map((status) => {
        return { ...publication, status };
      });
    }),
  )(
    "uploads nothing of $dashboard $limits when a server read is answered $status once while $moment",
    async ({ datasetIds, mapIds, settings, status, step }) => {
      await _withNativeDuckDb(async () => {
        const change = _changeBefore(step, () => {
          return _endAccess({ datasetId: LOCATED_DATASET_ID, status });
        });

        await _expectStopped(
          _publish({ settings, datasetIds, mapIds, isRepublish: true }),
        );

        expect(change).toHaveBeenCalledTimes(1);
        expect(mocks.uploadDataset).not.toHaveBeenCalled();
        expect(mocks.uploadMap).not.toHaveBeenCalled();
      });
    },
  );

  it.each(PUBLICATIONS)(
    "uploads nothing of $dashboard $limits when the workspace list once lacks the workspace while $moment",
    async ({ datasetIds, mapIds, settings, step }) => {
      await _withNativeDuckDb(async () => {
        const change = _changeBefore(step, _removeMembership);

        await _expectStopped(
          _publish({ settings, datasetIds, mapIds, isRepublish: true }),
        );

        expect(change).toHaveBeenCalledTimes(1);
        expect(mocks.uploadDataset).not.toHaveBeenCalled();
        expect(mocks.uploadMap).not.toHaveBeenCalled();
      });
    },
  );
});

describe("access that holds before the publish reads any data", () => {
  it.each(
    PUBLICATIONS.flatMap((publication) => {
      return [
        {
          ...publication,
          event: "a dataset it does not read loses access",
          change: () => {
            return _endAccess({ datasetId: publication.unusedId, status: 403 });
          },
        },
        {
          ...publication,
          event: "another workspace loses access",
          change: async () => {
            LocationReadScope.revokeWorkspace(OTHER_WORKSPACE_ID);
          },
        },
        {
          ...publication,
          event: "the same session's token is refreshed",
          change: async () => {
            LocationReadScope.onAuthChange("TOKEN_REFRESHED", LOCATED_USER_ID);
          },
        },
      ];
    }),
  )(
    "publishes $dashboard $limits when $event while $moment",
    async ({ change, datasetIds, mapIds, settings, step }) => {
      await _withNativeDuckDb(async () => {
        const changeOnce = _changeBefore(step, change);

        await _publish({ settings, datasetIds, mapIds, isRepublish: true });

        expect(changeOnce).toHaveBeenCalledTimes(1);
        expect(mocks.uploadDataset).toHaveBeenCalledTimes(datasetIds.length);
        expect(mocks.uploadMap).toHaveBeenCalledTimes(mapIds.length);
        expect(mocks.commit).toHaveBeenCalledTimes(1);
        expect(mocks.abort).not.toHaveBeenCalled();
      });
    },
  );
});
