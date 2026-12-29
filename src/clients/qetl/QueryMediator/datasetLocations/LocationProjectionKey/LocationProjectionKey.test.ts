/**
 * Unit tests for `LocationProjectionKey` confirming exact base-key passthrough
 * on confirmed unbound datasets (including `undefined`) and non-undefined
 * markers for all located and degraded states.
 */

import { describe, expect, it } from "vitest";
import {
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { LocationProjectionKey } from "@/clients/qetl/QueryMediator/datasetLocations/LocationProjectionKey/LocationProjectionKey";
import { getProjectionKey } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope.types";
import type { DatasetLocationsCatalog } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";

const SAMPLE_TICKET: LocationReadScopeTicket = {
  userId: LOCATED_USER_ID,
  workspaceId: LOCATED_WORKSPACE_ID,
  datasetId: LOCATED_DATASET_ID,
  sessionGeneration: 2,
  datasetEpoch: 0,
  platform: "web",
};

describe("LocationProjectionKey", () => {
  it("preserves baseProjectionKey verbatim including undefined for confirmed unbound datasets", () => {
    const renamedBaseKey = getProjectionKey([
      { originalName: "street", alias: "street_name" },
    ]);

    expect(
      LocationProjectionKey.fromDatasetSnapshot({
        baseProjectionKey: renamedBaseKey,
        locationState: "unbound",
        binding: undefined,
        stamp: undefined,
        ticket: SAMPLE_TICKET,
        workspaceEpoch: 0,
        loadState: undefined,
      }),
    ).toBe(renamedBaseKey);

    expect(
      LocationProjectionKey.fromDatasetSnapshot({
        baseProjectionKey: undefined,
        locationState: "unbound",
        binding: undefined,
        stamp: undefined,
        ticket: SAMPLE_TICKET,
        workspaceEpoch: 0,
        loadState: undefined,
      }),
    ).toBeUndefined();
  });

  it("omits confirmed unbound datasets with unread columns from probe projection keys", () => {
    const locations: DatasetLocationsCatalog = {
      bindingByDatasetId: {},
      locationColumnsByDatasetId: {},
      locationJoinByDatasetId: {},
      stampByDatasetId: {},
      stateByDatasetId: { [LOCATED_DATASET_ID]: "unbound" },
    };

    const probeKeys = LocationProjectionKey.fromCatalogForProbe({
      columnReplacements: {
        replacementsByDatasetId: {},
        projectionKeyByDatasetId: {},
      },
      datasetIds: [LOCATED_DATASET_ID],
      locations,
      ticketsByDatasetId: { [LOCATED_DATASET_ID]: SAMPLE_TICKET },
      workspaceEpoch: 0,
      getLoadedColumns: () => {
        return "all";
      },
      getWorkspaceEpoch: () => {
        return 0;
      },
    });

    expect(probeKeys).toEqual({});
  });

  it("still emits explicit non-undefined keys for degraded states when baseProjectionKey is undefined", () => {
    const binding = makeLocationSettingsForTest();
    const states = [
      "unread-settings",
      "broken",
      "unread-rows",
      "ready",
    ] as const;

    states.forEach((locationState) => {
      const key = LocationProjectionKey.fromDatasetSnapshot({
        baseProjectionKey: undefined,
        locationState,
        binding: locationState === "unread-settings" ? undefined : binding,
        stamp: locationState === "ready" ? "stamp-1" : undefined,
        ticket: SAMPLE_TICKET,
        workspaceEpoch: 0,
        loadState: locationState === "ready" ? "joined" : undefined,
      });
      expect(key).toBeDefined();
      expect(LocationProjectionKey.isLocationKey(key)).toBe(true);
    });
  });
});
