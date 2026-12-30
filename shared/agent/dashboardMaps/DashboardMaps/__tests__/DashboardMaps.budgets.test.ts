/** Tests link-budget decoupling and dataset-limit alignment for maps. */
import { describe, expect, it } from "vitest";
import {
  DashboardMaps,
  MAX_DASHBOARD_MAP_DATASETS,
  MAX_DASHBOARD_MAPS_JSON_CHARS,
} from "$/agent/dashboardMaps/DashboardMaps/DashboardMaps.ts";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias.ts";

const M1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";

function _makeDatasets(numDatasets: number) {
  return Array.from({ length: numDatasets }, (_, index) => {
    return {
      id: `bbbbbbbb-2222-4222-8222-${String(index).padStart(12, "0")}`,
      name: `Dataset ${index}`,
    };
  });
}

describe("DashboardMaps budgets and dataset limits", () => {
  it("keeps the full saved map list and allowlist when 135 dataset links alone exceed the JSON budget", () => {
    const datasets = _makeDatasets(135);
    const aliases = SqlTableAlias.fromDatasets(datasets);
    const context = DashboardMaps.makeContextFromRows({
      rows: [
        {
          id: M1,
          name: "Origins",
          layers: [
            {
              source: {
                dataSource: { __type: "Dataset", id: datasets[0]!.id },
              },
            },
          ],
        },
      ],
      datasets,
      workspaceSlug: "acme",
    });

    const section = DashboardMaps.makePromptSectionFromContext({
      context,
      aliases,
    });

    expect(context.status).toBe("available");
    expect(context.maps).toHaveLength(1);
    expect(section.status).toBe("available");
    expect(section.allowedMapIds).toEqual(new Set([M1]));
    expect(section.text).toContain('"status":"available"');
    expect(section.text).toContain(M1);
    expect(section.text).toContain('"links":[]');
    expect(section.text.length).toBeLessThanOrEqual(
      MAX_DASHBOARD_MAPS_JSON_CHARS + 200,
    );
  });

  it("keeps maps available when more than 200 datasets omit links before formatting", () => {
    const datasets = _makeDatasets(205);
    const aliases = SqlTableAlias.fromDatasets(datasets);
    const context = DashboardMaps.makeContextFromRows({
      rows: [
        {
          id: M1,
          name: "Origins",
          layers: [
            {
              source: {
                dataSource: { __type: "Dataset", id: datasets[0]!.id },
              },
            },
          ],
        },
      ],
      datasets,
      workspaceSlug: "acme",
    });
    const section = DashboardMaps.makePromptSectionFromContext({
      context,
      aliases,
    });

    expect(context.status).toBe("available");
    expect(context.maps).toHaveLength(1);
    expect(context.links).toEqual([]);
    expect(section.status).toBe("available");
    expect(section.allowedMapIds).toEqual(new Set([M1]));
    expect(section.text).toContain('"status":"available"');
    expect(section.text).toContain('"links":[]');
  });

  it("keeps a map with 101 readable datasets eligible", () => {
    const datasets101 = _makeDatasets(101);
    const context101 = DashboardMaps.makeContextFromRows({
      rows: [
        {
          id: M1,
          name: "Many layers",
          layers: datasets101.map((dataset) => {
            return {
              source: { dataSource: { __type: "Dataset", id: dataset.id } },
            };
          }),
        },
      ],
      datasets: datasets101,
      workspaceSlug: "acme",
    });

    expect(context101.status).toBe("available");
    expect(context101.maps).toHaveLength(1);
    expect(context101.maps[0]?.datasetIds).toHaveLength(101);
  });

  it("degrades a map over the shared dataset cap to unavailable", () => {
    const oversizedDatasets = _makeDatasets(MAX_DASHBOARD_MAP_DATASETS + 1);
    const oversizedContext = DashboardMaps.makeContextFromRows({
      rows: [
        {
          id: M1,
          name: "Too many layers",
          layers: oversizedDatasets.map((dataset) => {
            return {
              source: { dataSource: { __type: "Dataset", id: dataset.id } },
            };
          }),
        },
      ],
      datasets: oversizedDatasets,
      workspaceSlug: "acme",
    });

    expect(oversizedContext.status).toBe("unavailable");
    expect(oversizedContext.maps).toEqual([]);
  });
});
