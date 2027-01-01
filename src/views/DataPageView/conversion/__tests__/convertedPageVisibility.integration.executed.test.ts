/** Conversion and storage of saved Puck pages in Node. */
import { prop } from "@avandar/utils";
import { assert, describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { compareWithOldReaders } from "../compareWithOldReaders";
import { makeConversionResultFromAvaPageConfig } from "../makeConversionResultFromAvaPageConfig";
import {
  DATASET_ID,
  makeCard,
  makeChart,
  makeColumns,
  makeConfig,
  makeFilter,
  makeSidebarLayout,
} from "./makeAvaPageConfigs";

const FIELDS = {
  datasets: { [DATASET_ID]: ["county", "month", "cases"] },
  caseTypes: {},
};
const COUNTY_SQL = `SELECT county FROM "${DATASET_ID}"`;

function _expectStorageRoundTrip(document: DataPageDocument.T): void {
  expect(DataPageDocument.getStorageProblems(document)).toEqual([]);
  const stored: unknown = JSON.parse(JSON.stringify(document));
  const readBack = DataPageDocument.fromJson(stored, {
    isGadgetReadable: (block) => {
      return GadgetDescriptors.openBlock(block) !== undefined;
    },
  });
  expect(readBack).toStrictEqual({ status: "ready", document });
}

describe("makeConversionResultFromAvaPageConfig", () => {
  it("matches filters to their visible chart and its allocated id in reading order", () => {
    const main = makeChart({
      id: "chart",
      version: 0,
      prompt: "Main chart",
      rawSql: `SELECT county, upper(county) AS "County upper" FROM "${DATASET_ID}"`,
      globalFilterSubscription: {
        mode: "selected",
        subscribedFilterIds: ["main"],
      },
      localFilters: [
        {
          id: "computed",
          label: "",
          columnName: "County upper",
          mode: "select_single",
          optionsRaw: "",
          defaultValue: "KERN",
        },
      ],
    });
    const sidebar = makeChart({
      id: "chart",
      version: 0,
      prompt: "Sidebar chart",
      rawSql: COUNTY_SQL,
      globalFilterSubscription: {
        mode: "selected",
        subscribedFilterIds: ["side"],
      },
    });
    const config = makeConfig({
      version: 5,
      content: [
        makeSidebarLayout({
          sidebarPosition: "right",
          sidebar: [
            makeFilter({
              id: "side-control",
              filterId: "side",
              defaultValue: "Alpine",
            }),
            sidebar,
          ],
          main: [makeFilter({ id: "main-control", filterId: "main" }), main],
        }),
      ],
    });
    const result = makeConversionResultFromAvaPageConfig({
      config,
      name: "P",
      fields: FIELDS,
    });

    assert(result.status === "converted", JSON.stringify(result));
    expect(result.document.filters).toMatchObject([
      { id: "main", defaults: ["Kern"] },
    ]);
    const gadgets = DataPageDocument.getGadgetBlocks(result.document);
    expect(gadgets).toMatchObject([
      {
        id: "chart",
        name: "Main chart (County upper: KERN)",
        settings: {
          query: { sql: expect.stringContaining(`"County upper" = 'KERN'`) },
        },
      },
      {
        id: "chart--2",
        name: "Sidebar chart",
        hideName: true,
        ownFilters: [{ id: "side", defaults: ["Alpine"] }],
      },
    ]);
    expect(gadgets[0]).not.toHaveProperty("hideName");
    expect(gadgets[0]).not.toHaveProperty("ownFilters");
    expect(result.changes).toContainEqual({
      blockId: "chart",
      filterRef: { scope: "local", ownerId: "chart", id: "computed", index: 0 },
      kind: "filter_kept_in_query",
      detail: expect.stringContaining("County upper: KERN"),
    });
    expect(result.changes).toContainEqual({
      kind: "filter_merged",
      filterRef: { scope: "page", ownerId: "side-control", id: "side" },
      filterTargets: [{ datasetId: DATASET_ID, columnName: "county" }],
      detail: expect.stringContaining("own filter: chart--2."),
    });
    _expectStorageRoundTrip(result.document);
  });

  it("keeps hidden and detached charts and filters out of the document and filter decisions", () => {
    const visible = [
      makeFilter(),
      makeChart({ id: "visible", version: 0, rawSql: COUNTY_SQL }),
    ];
    const hidden = makeCard({
      id: "hidden-card",
      content: [
        {
          type: "Filter",
          props: {
            ...makeFilter({
              id: "hidden-filter",
              label: "Hidden",
              columnName: "month",
            }).props,
            defaultValue: ["Kern"],
          },
        },
        makeChart({ id: "hidden-chart", version: 0 }),
      ],
    });
    const detached = makeCard({
      id: "detached-card",
      content: [
        makeFilter({
          id: "detached-filter",
          label: "Detached",
          columnName: "month",
        }),
        {
          type: "DataViz",
          props: {
            ...makeChart({ id: "detached-chart", version: 0 }).props,
            globalFilterSubscription: {
              mode: "selected",
              subscribedFilterIds: {},
            },
          },
        },
      ],
    });
    const baseConfig = makeConfig({
      version: 5,
      content: [makeColumns({ col1: visible })],
    });
    const config = {
      ...makeConfig({
        version: 5,
        content: [makeColumns({ col1: visible, col3: [hidden] })],
      }),
      zones: { "removed:content": [detached] },
    };
    const base = makeConversionResultFromAvaPageConfig({
      config: baseConfig,
      name: "P",
      fields: FIELDS,
    });
    const result = makeConversionResultFromAvaPageConfig({
      config,
      name: "P",
      fields: FIELDS,
    });

    assert(base.status === "converted", JSON.stringify(base));
    assert(result.status === "converted", JSON.stringify(result));
    expect(result.document).toStrictEqual(base.document);
    expect(result.document.filters).toMatchObject([
      {
        id: "county",
        label: "County",
        defaults: ["Kern"],
        targets: [{ datasetId: DATASET_ID, columnName: "county" }],
      },
    ]);
    const hiddenChanges = result.changes.filter(({ kind }) => {
      return kind === "block_hidden";
    });
    expect(hiddenChanges.map(prop("blockId"))).toEqual([
      "hidden-card",
      "hidden-filter",
      "hidden-chart",
      "detached-card",
      "detached-filter",
      "detached-chart",
    ]);
    expect(
      result.changes.filter(({ kind }) => {
        return kind !== "block_hidden";
      }),
    ).toEqual(base.changes);
    _expectStorageRoundTrip(result.document);
  });

  it("reports detached descendants stored in generic slots", () => {
    const sidebar = makeSidebarLayout({
      id: "detached-sidebar",
      sidebarPosition: "right",
      sidebar: [makeFilter({ id: "detached-sidebar-filter" })],
      main: [makeChart({ id: "detached-chart", version: 0 })],
    });
    const baseConfig = makeConfig({
      version: 5,
      content: [
        makeFilter(),
        makeChart({ id: "visible", version: 0, rawSql: COUNTY_SQL }),
      ],
    });
    const config = {
      ...baseConfig,
      zones: {
        "removed:content": [
          {
            type: "RemovedLayout",
            props: {
              id: "removed-layout",
              content: [
                {
                  ...sidebar,
                  props: {
                    obsoleteSlot: [makeFilter({ id: "obsolete-slot-filter" })],
                    ...sidebar.props,
                  },
                },
              ],
              footer: [makeFilter({ id: "detached-footer-filter" })],
            },
          },
        ],
      },
    };
    const base = makeConversionResultFromAvaPageConfig({
      config: baseConfig,
      name: "P",
      fields: FIELDS,
    });
    const result = makeConversionResultFromAvaPageConfig({
      config,
      name: "P",
      fields: FIELDS,
    });

    assert(base.status === "converted", JSON.stringify(base));
    assert(result.status === "converted", JSON.stringify(result));
    expect(result.document).toStrictEqual(base.document);
    expect(
      result.changes
        .filter(({ kind }) => {
          return kind === "block_hidden";
        })
        .map(prop("blockId")),
    ).toEqual([
      "removed-layout",
      "detached-sidebar",
      "detached-chart",
      "detached-sidebar-filter",
      "obsolete-slot-filter",
      "detached-footer-filter",
    ]);
    expect(
      result.changes.filter(({ kind }) => {
        return kind !== "block_hidden";
      }),
    ).toEqual(base.changes);
  });
});

it("keeps the place of a chart with no question and gives it no filters", () => {
  const otherDataset = "00000000-0000-4000-8000-000000000002";
  const otherSql = `SELECT county FROM "${otherDataset}"`;
  const config = makeConfig({
    version: 5,
    content: [
      makeFilter({ columnName: "place", label: "Place", defaultValue: "KERN" }),
      makeChart({ id: "before", version: 0, rawSql: COUNTY_SQL }),
      makeChart({
        id: "unnamed",
        prompt: "",
        version: 0,
        rawSql: `SELECT upper(county) AS place, cases FROM "${DATASET_ID}"`,
        localFilters: [
          {
            id: "own",
            columnName: "cases",
            label: "Cases",
            mode: "select_single",
            defaultValue: "5",
            optionsRaw: "",
          },
        ],
      }),
      makeChart({ id: "after", version: 0, rawSql: otherSql, prompt: "  " }),
    ],
  });
  const fields = {
    ...FIELDS,
    datasets: { ...FIELDS.datasets, [otherDataset]: ["county"] },
  };
  const result = makeConversionResultFromAvaPageConfig({
    config,
    name: "Page",
    fields,
  });
  assert(result.status === "converted");

  const gadgets = DataPageDocument.getGadgetBlocks(result.document);
  expect(gadgets.map(prop("id"))).toEqual(["before", "unnamed", "after"]);
  const [, unnamed, after] = gadgets;
  assert(unnamed && after);
  expect(unnamed.settings).toMatchObject({
    query: { sql: "" },
    columns: { registry: { columns: [] } },
  });
  expect(unnamed).not.toHaveProperty("name");
  expect(unnamed).not.toHaveProperty("ownFilters");
  expect(unnamed).not.toHaveProperty("pageFilters");
  expect(GadgetDescriptors.openBlock(unnamed)?.isReady).toBe(false);
  expect(GadgetDescriptors.openBlock(after)?.isReady).toBe(true);
  expect(after.settings).toMatchObject({ query: { sql: otherSql } });
  expect(result.document.filters).toEqual([]);
  expect(
    result.changes.filter(({ blockId }) => {
      return blockId === "unnamed";
    }),
  ).toEqual([
    {
      blockId: "unnamed",
      kind: "chart_query_removed",
      detail: expect.any(String),
    },
  ]);
  expect(result.changes).toContainEqual(
    expect.objectContaining({ blockId: "filter", kind: "filter_removed" }),
  );
  expect(compareWithOldReaders({ config, ...result, fields })).toEqual([]);

  const withoutDataset = DataPageDocument.mapBlocks(
    result.document,
    (block) => {
      return block.type === "gadget" && block.id === "after"
        ? { ...block, settings: { query: { sql: "SELECT 1" } } }
        : block;
    },
  );
  expect(
    compareWithOldReaders({
      config,
      ...result,
      fields,
      document: withoutDataset,
    }),
  ).toEqual([`Missing dataset ${otherDataset} in chart after`]);
  _expectStorageRoundTrip(result.document);
});
