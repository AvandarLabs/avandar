import { camelCaseKeysIfReversible, snakeCaseKeysDeep } from "@avandar/utils";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers";
import { describe, expect, it } from "vitest";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import type { V5_AvaPageData } from "./AvaPageDataMigrationV5.types";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

/**
 * Narrows an upgraded document to the version 5 shape `downgrade` takes. The
 * current DataViz `vizType` also allows `"plugin"`, which version 5 keeps out
 * of its frozen version 4 list. These documents hold only built-in charts.
 */
function _asV5Data(data: AvaPageData): V5_AvaPageData {
  return data as V5_AvaPageData;
}

/**
 * Registered migrations preserve legacy targets without allocating bindings.
 */
type StoredConfig = Parameters<
  typeof DashboardParsers.fromModelUpdateToDBUpdate
>[0]["config"];

describe("AvaPage v5 bindings", () => {
  it("marks nested legacy charts unresolved while preserving their names and filter values", () => {
    const chart = {
      type: "DataViz",
      props: {
        id: "chart",
        nlQuery: {
          prompt: "Sales",
          rawSql: "SELECT revenue FROM sales",
          generations: [],
        },
        vizType: "line",
        vizConfig: {
          vizType: "line",
          xAxisKey: "region",
          series: [
            {
              renderAs: "line",
              key: "revenue",
              color: "#123456",
              label: "Revenue trend",
              strokeWidth: 4,
            },
          ],
          withLegend: true,
        },
        localFilters: [
          {
            id: "local",
            columnName: "region",
            label: "Region",
            mode: "select_single",
            optionsRaw: "North,South",
            defaultValue: "North",
          },
        ],
        globalFilterSubscription: {
          mode: "selected",
          subscribedFilterIds: ["global"],
        },
      },
    };
    const document = {
      root: { props: { schemaVersion: 4, title: "Saved" } },
      content: [
        {
          type: "Card",
          props: { id: "card", title: "Chart", content: [chart] },
        },
      ],
      zones: { "zone:content": [chart] },
    };
    const original = JSON.stringify(document);
    const upgraded = upgradeAvaPageData(document);
    expect(upgraded.root.props?.schemaVersion).toBe(5);
    expect(upgraded.content[0]?.props).toMatchObject({
      content: [
        { ...chart, props: { ...chart.props, columnBindingVersion: 0 } },
      ],
    });
    expect(upgraded.zones?.["zone:content"]).toEqual([
      { ...chart, props: { ...chart.props, columnBindingVersion: 0 } },
    ]);
    expect(JSON.stringify(document)).toBe(original);
    expect(upgradeAvaPageData(upgraded)).toEqual(upgraded);
  });
});

it("keeps the names that a page takes from its blocks and filters", () => {
  const filterId = "3f2a1b4c-1d2e-4f3a-8b9c-0a1b2c3d4e5f";
  const config = {
    root: { props: { schemaVersion: 5, title: "Saved" } },
    content: [
      {
        type: "DataViz",
        props: {
          id: "chart",
          globalFilterTargets: {
            [filterId]: { kind: "columnId", columnId: "region-id" },
          },
        },
      },
    ],
    zones: { "card-1:content": [] },
  };

  const stored = DashboardParsers.fromModelUpdateToDBUpdate({ config }).config;

  expect(stored).toMatchObject({
    content: [{ props: { global_filter_targets: { [filterId]: {} } } }],
    zones: { "card-1:content": [] },
  });
  expect(camelCaseKeysIfReversible(stored)).toEqual(config);
});

it("unwraps version-zero charts exactly and rejects missing persisted bound targets", async () => {
  const { AvaPageDataMigrationV5 } = await import("./AvaPageDataMigrationV5");
  const legacy = {
    root: { props: { schemaVersion: 4, title: "Saved" } },
    content: [
      {
        type: "DataViz",
        props: {
          id: "chart",
          vizType: "table",
          vizConfig: { vizType: "table" },
          nlQuery: {
            prompt: "",
            rawSql: "SELECT region FROM sales",
            generations: [],
          },
          localFilters: [],
          globalFilterSubscription: { mode: "all", subscribedFilterIds: [] },
        },
      },
    ],
  };
  const upgraded = upgradeAvaPageData(legacy);
  expect(AvaPageDataMigrationV5.downgrade(_asV5Data(upgraded))).toEqual(legacy);
  const bound = {
    ...upgraded,
    content: [
      {
        type: "DataViz",
        props: {
          ...upgraded.content[0]!.props,
          columnBindingVersion: 1,
          columnBindings: {
            version: 1,
            scopeKey: "chart",
            sqlKey: "SELECT region FROM sales",
            columns: [],
          },
          globalFilterTargets: {
            global: {
              kind: "columnId",
              columnId: "missing",
              authoringColumnName: "region",
            },
          },
        },
      },
    ],
  };
  expect(() => {
    return AvaPageDataMigrationV5.downgrade(
      _asV5Data(bound as typeof upgraded),
    );
  }).toThrow(/global filter.*persisted binding/i);
});

it("downgrades bound chart and local targets using only persisted names", async () => {
  const { AvaPageDataMigrationV5 } = await import("./AvaPageDataMigrationV5");
  const bound = upgradeAvaPageData({
    root: { props: { schemaVersion: 5, title: "Bound" } },
    content: [
      {
        type: "DataViz",
        props: {
          id: "chart",
          columnBindingVersion: 1,
          nlQuery: {
            prompt: "",
            rawSql: "SELECT region, amount FROM sales",
            generations: [],
          },
          vizType: "line",
          vizConfig: {
            vizType: "line",
            xAxisKey: "region-id",
            series: [
              {
                key: "amount-id",
                renderAs: "line",
                label: "Revenue",
                strokeWidth: 4,
                color: "#123456",
              },
            ],
            withLegend: true,
          },
          columnBindings: {
            version: 1,
            scopeKey: "chart",
            sqlKey: "SELECT region, amount FROM sales",
            columns: [
              { id: "region-id", name: "region", dataType: "varchar" },
              { id: "amount-id", name: "amount", dataType: "double" },
            ],
          },
          localFilters: [
            {
              id: "local",
              columnId: "region-id",
              label: "Region",
              mode: "select_single",
              optionsRaw: "North,South",
              defaultValue: "North",
            },
          ],
          globalFilterSubscription: { mode: "all", subscribedFilterIds: [] },
          globalFilterTargets: {
            global: {
              kind: "columnId",
              columnId: "region-id",
              authoringColumnName: "region",
            },
          },
        },
      },
    ],
  });
  // The app's own names are stored in snake case.
  const stored = DashboardParsers.fromModelUpdateToDBUpdate({
    // A page of this version is stored the same way as the latest one.
    config: bound as StoredConfig,
  });
  expect(stored.config).toEqual(snakeCaseKeysDeep(bound));

  const downgraded = AvaPageDataMigrationV5.downgrade(_asV5Data(bound));
  expect(downgraded.content[0]?.props).toMatchObject({
    vizConfig: {
      xAxisKey: "region",
      series: [
        { key: "amount", label: "Revenue", strokeWidth: 4, color: "#123456" },
      ],
    },
    localFilters: [{ columnName: "region", defaultValue: "North" }],
  });
  expect(downgraded.content[0]?.props).not.toHaveProperty("columnBindings");
  expect(downgraded.content[0]?.props).not.toHaveProperty(
    "columnBindingVersion",
  );
});

it.each([["territory"], ["region", "territory"]])(
  "rejects a shared global target that v4 cannot represent across %j",
  async (...names) => {
    const { AvaPageDataMigrationV5 } = await import("./AvaPageDataMigrationV5");
    const document = upgradeAvaPageData({
      root: { props: { schemaVersion: 5, title: "Shared filter" } },
      content: [
        {
          type: "Filter",
          props: {
            id: "control",
            filterId: "global",
            columnName: "region",
            label: "Region",
            mode: "select_single",
            optionsRaw: "North,South",
            defaultValue: "North",
          },
        },
        ...names.map((name, index) => {
          return {
            type: "DataViz",
            props: {
              id: `chart-${index}`,
              columnBindingVersion: 1,
              nlQuery: {
                prompt: "",
                rawSql: `SELECT region AS ${name} FROM sales`,
                generations: [],
              },
              vizType: "table",
              vizConfig: { vizType: "table" },
              localFilters: [],
              globalFilterSubscription: {
                mode: "all",
                subscribedFilterIds: [],
              },
              columnBindings: {
                version: 1,
                scopeKey: `chart-${index}`,
                sqlKey: `SELECT region AS ${name} FROM sales`,
                columns: [{ id: `column-${index}`, name, dataType: "varchar" }],
              },
              globalFilterTargets: {
                global: {
                  kind: "columnId",
                  columnId: `column-${index}`,
                  authoringColumnName: "region",
                },
              },
            },
          };
        }),
      ],
    });
    const original = JSON.stringify(document);
    expect(() => {
      return AvaPageDataMigrationV5.downgrade(_asV5Data(document));
    }).toThrow(/global filter.*cannot be represented.*v4/i);
    expect(JSON.stringify(document)).toBe(original);
  },
);
