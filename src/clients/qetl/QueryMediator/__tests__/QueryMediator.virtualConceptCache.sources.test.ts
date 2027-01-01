/**
 * Tests that an ordinary query over a saved concept query notices a location
 * change in a dataset the concept reads.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  makeFoundLocationForTest,
  makeLocatedColumnsForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import {
  CONCEPT_ID,
  CONCEPT_PLAN,
  DATASET_ID,
  datasetColumnGetAllMock,
  resetConceptMediatorMocks,
  SPINE_TABLE,
  VIRTUAL_DATASET_ID,
} from "./QueryMediator.concepts.fixtures";
import {
  createCachedQuery,
  MATERIALIZED_SOURCES,
  OUTER_SQL,
  WORKSPACE_ID,
} from "./QueryMediator.virtualConceptCacheTestHelpers";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  RelationCacheWrite,
  VirtualLocationSource,
} from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { QetlRunnerOptions } from "@/clients/qetl/QueryMediator/QueryMediator.types";

// Registers the fixture's module mocks before any import above loads a client.
await vi.hoisted(async () => {
  await import("./QueryMediator.concepts.fixtures");
});

const CONCEPT_LEASE_NAMES = [
  VIRTUAL_DATASET_ID,
  DATASET_ID,
  SPINE_TABLE,
  `concept_${CONCEPT_ID}`,
] as Dataset.Id[];

/** A warm query whose lease already covers the concept it names. */
async function _createWarmQuery(
  options: Readonly<{
    tier: "queryable" | "storage";
    virtualSources: readonly VirtualLocationSource[] | undefined;
    assertQueryDependencies?: QetlRunnerOptions["assertQueryDependencies"];
  }>,
) {
  return await createCachedQuery({
    ...options,
    getDuckDbLeaseDatasetIds: async () => {
      return CONCEPT_LEASE_NAMES;
    },
  });
}

/** Gives the dataset behind the concept locations. */
function _addContributorLocations(): void {
  const owner = { datasetId: DATASET_ID, workspaceId: WORKSPACE_ID };
  datasetColumnGetAllMock.mockResolvedValue(
    makeLocatedColumnsForTest().map((column) => {
      return { ...column, ...owner };
    }),
  );
  CatalogReads.setDependenciesForTest({
    getGeocodingBindingByDatasetId: async ({ datasetId }) => {
      return datasetId === DATASET_ID
        ? makeLocationSettingsForTest(owner)
        : undefined;
    },
    getFoundLocationsByDatasetId: async () => {
      return [makeFoundLocationForTest(owner)];
    },
  });
}

beforeEach(() => {
  resetConceptMediatorMocks();
  QueryableRelationColumns.clear();
});

describe.each(["queryable", "storage"] as const)(
  "a saved concept query warm in the %s tier",
  (tier) => {
    it("runs again once a dataset the concept reads gains locations", async () => {
      const query = await _createWarmQuery({
        tier,
        virtualSources: MATERIALIZED_SOURCES,
      });
      _addContributorLocations();

      const result = await query.runQuery({ rawSql: OUTER_SQL });

      expect(result.data).toEqual([{ value: "current collection" }]);
      const writeCalls: ReadonlyArray<readonly RelationCacheWrite[]> =
        query.write.mock.calls;
      const written = writeCalls.find(([write]) => {
        return write?.identity.relation.id === VIRTUAL_DATASET_ID;
      });
      expect(written?.[0]?.locationSources).toEqual([
        expect.objectContaining({ datasetId: DATASET_ID, state: "ready" }),
      ]);
    });

    it("runs again when its saved rows name no sources", async () => {
      const query = await _createWarmQuery({ tier, virtualSources: undefined });
      const result = await query.runQuery({ rawSql: OUTER_SQL });
      expect(result.data).toEqual([{ value: "current collection" }]);
    });

    it("is refused once a dataset behind its rows may not be read", async () => {
      const query = await _createWarmQuery({
        tier,
        virtualSources: MATERIALIZED_SOURCES,
        assertQueryDependencies: async (datasetIds) => {
          if (datasetIds.includes(DATASET_ID)) {
            throw new Error("Access was removed");
          }
          return [...datasetIds];
        },
      });
      await expect(query.runQuery({ rawSql: OUTER_SQL })).rejects.toThrow(
        "Access was removed",
      );
      expect(query.readPayload).not.toHaveBeenCalled();
      expect(query.write).not.toHaveBeenCalled();
    });

    it("is served without planning the concept while nothing changed", async () => {
      const query = await _createWarmQuery({
        tier,
        virtualSources: MATERIALIZED_SOURCES,
      });
      const result = await query.runQuery({ rawSql: OUTER_SQL });
      expect(result.data).toEqual([{ value: "materialized collection" }]);
      const plans = await Promise.all(
        query.planConceptRelations.mock.results.map(({ value }) => {
          return value;
        }),
      );
      expect(plans.flat()).not.toContain(CONCEPT_PLAN);
    });
  },
);
