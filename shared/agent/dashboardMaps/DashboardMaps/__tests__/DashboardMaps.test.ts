/**
 * Tests the saved-map catalog builder, canonical Maps link contract, and
 * prompt data formatter.
 */
import { describe, expect, it } from "vitest";
import { DashboardMaps } from "$/agent/dashboardMaps/DashboardMaps/DashboardMaps.ts";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias.ts";

const M1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const M2 = "aaaaaaaa-2222-4222-8222-aaaaaaaaaaaa";
const M3 = "aaaaaaaa-3333-4333-8333-aaaaaaaaaaaa";
const D1 = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";
const D2 = "cccccccc-3333-4333-8333-cccccccccccc";
const PRIVATE_ID = "eeeeeeee-5555-4555-8555-eeeeeeeeeeee";

describe("DashboardMaps.makeContextFromRows", () => {
  it("matches direct dataset sources and both boundary bindings once, deterministically", () => {
    const datasets = [
      { id: D2, name: "Districts" },
      { id: D1, name: "Requests" },
    ];
    const layers = [
      null,
      "not-a-layer",
      {
        source: { dataSource: { __type: "Dataset", id: D2 } },
        geoBinding: {
          type: "joinToBoundaries",
          boundary: { datasetId: D1 },
        },
      },
      {
        source: { dataSource: { __type: "Dataset", id: D1 } },
        geoBinding: {
          type: "aggregatePointsToBoundaries",
          boundary: { datasetId: D2 },
        },
      },
      {
        source: { dataSource: { __type: "Dataset", id: "not-a-uuid" } },
        geoBinding: {
          type: "joinToBoundaries",
          boundary: { datasetId: "bad-uuid" },
        },
      },
      {
        source: { dataSource: { __type: "Concept", id: D1 } },
      },
    ];
    const rows = [
      { id: M1, name: "Origins", layers },
      {
        id: M2,
        name: "Concept Only",
        layers: [{ source: { dataSource: { __type: "Concept", id: D1 } } }],
      },
    ];

    const context = DashboardMaps.makeContextFromRows({
      rows,
      datasets,
      workspaceSlug: "north team",
    });
    const reversedContext = DashboardMaps.makeContextFromRows({
      rows: [...rows].reverse().map((row) => {
        return { ...row, layers: [...row.layers].reverse() };
      }),
      datasets: [...datasets].reverse(),
      workspaceSlug: "north team",
    });

    expect(context.status).toBe("available");
    expect(context.maps).toEqual([
      { id: M1, name: "Origins", datasetIds: [D1, D2] },
    ]);
    expect(reversedContext).toEqual(context);
    expect(context.links).toEqual([
      { datasetId: D1, href: `/north%20team/map?datasetId=${D1}` },
      { datasetId: D2, href: `/north%20team/map?datasetId=${D2}` },
    ]);
  });

  it("omits a map when any referenced source or boundary dataset is unreadable", () => {
    const datasets = [{ id: D1, name: "Requests" }];
    const rows = [
      {
        id: M1,
        name: "Readable Map",
        layers: [{ source: { dataSource: { __type: "Dataset", id: D1 } } }],
      },
      {
        id: M2,
        name: "Mixed Source Map",
        layers: [
          { source: { dataSource: { __type: "Dataset", id: D1 } } },
          { source: { dataSource: { __type: "Dataset", id: PRIVATE_ID } } },
        ],
      },
      {
        id: M3,
        name: "Private Boundary Map",
        layers: [
          {
            source: { dataSource: { __type: "Dataset", id: D1 } },
            geoBinding: {
              type: "joinToBoundaries",
              boundary: { datasetId: PRIVATE_ID },
            },
          },
        ],
      },
    ];

    const context = DashboardMaps.makeContextFromRows({
      rows,
      datasets,
      workspaceSlug: "acme",
    });

    expect(context.maps).toEqual([
      { id: M1, name: "Readable Map", datasetIds: [D1] },
    ]);
    const formatted = DashboardMaps.makePromptTextFromContext({
      context,
      aliases: SqlTableAlias.fromDatasets(datasets),
    });
    expect(formatted).not.toContain(PRIVATE_ID);
    expect(formatted).not.toContain("Mixed Source Map");
    expect(formatted).not.toContain("Private Boundary Map");
  });

  it("distinguishes an unavailable read from an empty available map list", () => {
    const datasets = [{ id: D1, name: "Requests" }];

    const failed = DashboardMaps.makeContextFromRows({
      rows: undefined,
      datasets,
      workspaceSlug: "north team",
    });
    const empty = DashboardMaps.makeContextFromRows({
      rows: [],
      datasets,
      workspaceSlug: "north team",
    });
    const noSlug = DashboardMaps.makeContextFromRows({
      rows: [],
      datasets,
      workspaceSlug: undefined,
    });

    expect(failed.status).toBe("unavailable");
    expect(failed.maps).toEqual([]);
    expect(failed.links[0]?.href).toBe(`/north%20team/map?datasetId=${D1}`);
    expect(empty).toMatchObject({ status: "available", maps: [] });
    expect(noSlug.links).toEqual([]);
  });

  it("ignores rows with malformed map IDs or non-array layers", () => {
    const datasets = [{ id: D1, name: "Requests" }];
    const context = DashboardMaps.makeContextFromRows({
      rows: [
        {
          id: "not-a-uuid",
          name: "Bad Map",
          layers: [{ source: { dataSource: { __type: "Dataset", id: D1 } } }],
        },
        {
          id: M1,
          name: "Null Layers",
          layers: null,
        },
      ],
      datasets,
      workspaceSlug: "acme",
    });

    expect(context.maps).toEqual([]);
  });
});
