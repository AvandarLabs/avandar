import { describe, expect, it } from "vitest";
import { collectDatasetIds } from "$/models/Dashboard/collectDatasetIds/collectDatasetIds.ts";
import type { Dashboard } from "$/models/Dashboard/Dashboard.ts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";

/** A dashboard with every field set, carrying the given config. */
function createDashboard(config: Dashboard.T["config"]): Dashboard.T {
  return {
    __type: "Dashboard",
    config,
    createdAt: "2026-01-01T00:00:00.000Z",
    description: undefined,
    id: "11111111-1111-4111-8111-111111111111" as Dashboard.Id,
    isPublic: false,
    isRestricted: false,
    name: "Covid dashboard",
    ownerId: "22222222-2222-4222-8222-222222222222" as Dashboard.T["ownerId"],
    ownerProfileId:
      "33333333-3333-4333-8333-333333333333" as Dashboard.T["ownerProfileId"],
    slug: undefined,
    updatedAt: "2026-01-01T00:00:00.000Z",
    visibility: "draft",
    workspaceId:
      "44444444-4444-4444-8444-444444444444" as Dashboard.T["workspaceId"],
  };
}

describe("collectDatasetIds", () => {
  it("returns dataset ids referenced in dashboard config", () => {
    const datasetA = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
    const datasetB = "00000000-0000-4000-8000-000000000002" as Dataset.Id;
    const dashboard = createDashboard({
      content: [
        {
          props: {
            nlQuery: {
              rawSql: `SELECT * FROM "${datasetA}"`,
            },
          },
        },
      ],
    });

    const ids = collectDatasetIds(dashboard, [datasetA, datasetB]);
    expect(ids).toEqual([datasetA]);
  });

  it("returns full when no datasets are referenced", () => {
    const dashboard = createDashboard({ content: [] });
    expect(collectDatasetIds(dashboard, [])).toEqual([]);
  });
});
