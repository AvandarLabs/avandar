/** Comparisons and reports for converted pages in the Node runtime. */
import { assert, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { compareWithOldReaders } from "../compareWithOldReaders";
import { convertAvaPageConfig } from "../convertAvaPageConfig";
import {
  DATASET_ID,
  makeChart,
  makeColumns,
  makeConfig,
  makeFilter,
  makeMap,
  makeOldPage,
} from "../fixtures/makeAvaPageConfigs";
import { makeConversionReport } from "../makeConversionReport";

it("compares an upgraded V0 page and reports a removed chart and dataset", () => {
  const config = makeOldPage(undefined);
  const result = convertAvaPageConfig({
    config,
    name: "Page",
    fields: { datasets: { [DATASET_ID]: ["month", "cases"] }, caseTypes: {} },
  });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, ...result })).toEqual([]);
  const document = { ...result.document, blocks: [] };
  const mismatches = compareWithOldReaders({ config, document, changes: [] });
  expect(
    mismatches.filter((value) => {
      return value.startsWith("Missing chart");
    }),
  ).toHaveLength(2);
  expect(
    mismatches.filter((value) => {
      return value.includes(DATASET_ID);
    }),
  ).toHaveLength(2);
});

it("reports totals, escaped names, and changes by severity", () => {
  const base = {
    id: "1",
    name: "One|\nTwo",
    visibility: "private",
    version: 5,
    blocksBefore: {},
    blocksAfter: {},
    mismatches: [],
    changes: [],
  };
  const report = makeConversionReport(
    [
      { ...base, outcome: "same" },
      {
        ...base,
        id: "2",
        outcome: "numbers_may_change",
        changes: [
          {
            kind: "numbers_may_change",
            blockId: "chart",
            detail: "Different numbers",
          },
          { kind: "filter_not_followed", blockId: "chart", detail: "Stops" },
          { kind: "filter_merged", detail: "Kept A over B" },
          {
            kind: "filter_kept_in_query",
            blockId: "fixed-only",
            detail: "Fixed predicate remains in the query",
          },
        ],
      },
      { ...base, id: "3", outcome: "failed", failure: "Invalid" },
    ],
    new Date("2026-01-01T00:00:00Z"),
  );
  expect(report).toContain("3 pages");
  expect(report).toContain("One\\| Two");
  expect(report).toContain("Different numbers");
  expect(report).toContain("Stops");
  expect(report).toContain("Kept A over B");
  expect(report).toContain("Computed column charts: 2");
  const stopped = report
    .split("## Charts that stop following a filter")[1]
    ?.split("## Merged filters")[0];
  expect(stopped).toContain("| One\\| Two | chart | Stops |");
  expect(stopped).toContain(
    "| One\\| Two | fixed-only | Fixed predicate remains in the query |",
  );
  expect(report.indexOf("failed")).toBeLessThan(report.lastIndexOf("same"));
});

it("attributes hidden charts and their datasets to the hidden block", () => {
  const config = makeConfig({
    version: 5,
    content: [
      makeColumns({ col1: [], col2: [], col3: [makeChart({ id: "hidden" })] }),
    ],
  });
  const result = convertAvaPageConfig({
    config,
    name: "Page",
    fields: { datasets: {}, caseTypes: {} },
  });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, ...result })).toEqual([]);
  expect(
    compareWithOldReaders({ config, document: result.document, changes: [] }),
  ).toHaveLength(2);
});

it("keeps comparing other charts when a query is not analyzable", () => {
  const config = makeConfig({
    version: 5,
    content: [
      makeChart({ id: "bad", rawSql: "DELETE FROM things" }),
      makeChart({ id: "good" }),
    ],
  });
  const result = convertAvaPageConfig({
    config,
    name: "Page",
    fields: { datasets: {}, caseTypes: {} },
  });
  assert(result.status === "converted");
  const document = {
    ...result.document,
    blocks: result.document.blocks.filter((block) => {
      return block.type !== "gadget" || block.id !== "good";
    }),
  };
  const mismatches = compareWithOldReaders({ config, document, changes: [] });
  expect(mismatches).toHaveLength(4);
  expect(mismatches.join(" ")).toContain("bad query was not compared");
  expect(mismatches.join(" ")).toContain(
    "Converted chart bad query was not compared",
  );
  expect(mismatches.join(" ")).toContain("Missing chart good");
  expect(mismatches.join(" ")).toContain(DATASET_ID);
});

it("compares map IDs and filter fields, respecting reported losses", () => {
  const config = makeConfig({
    version: 5,
    content: [
      makeMap(),
      makeFilter(),
      makeChart({ version: 0, rawSql: `SELECT county FROM "${DATASET_ID}"` }),
    ],
  });
  const result = convertAvaPageConfig({
    config,
    name: "Page",
    fields: { datasets: { [DATASET_ID]: ["county"] }, caseTypes: {} },
  });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, ...result })).toEqual([]);
  const document = {
    ...result.document,
    filters: [],
    blocks: result.document.blocks.filter((block) => {
      return block.type !== "gadget" || block.kind !== "map";
    }),
  };
  const mismatches = compareWithOldReaders({ config, document, changes: [] });
  expect(mismatches).toHaveLength(2);
  expect(mismatches.join(" ")).toContain("Missing map map");
  expect(mismatches.join(" ")).toContain("Missing filter field county");
});

it("compares datasets per chart even when another chart retains the old dataset", () => {
  const secondId = "00000000-0000-4000-8000-000000000099";
  const config = makeConfig({
    version: 5,
    content: [makeChart({ id: "one" }), makeChart({ id: "two" })],
  });
  const result = convertAvaPageConfig({
    config,
    name: "Page",
    fields: { datasets: {}, caseTypes: {} },
  });
  assert(result.status === "converted");
  const document = {
    ...result.document,
    blocks: result.document.blocks.map((block) => {
      return block.type === "gadget" && block.id === "one"
        ? {
            ...block,
            settings: { query: { sql: `SELECT * FROM "${secondId}"` } },
          }
        : block;
    }),
  };
  const mismatches = compareWithOldReaders({ config, document, changes: [] });
  expect(mismatches).toHaveLength(2);
  expect(mismatches.join(" ")).toContain(DATASET_ID);
  expect(mismatches.join(" ")).toContain(secondId);
});

it("does not let another chart's own filter hide a missing local filter", () => {
  const local = (id: string) => {
    return {
      id,
      label: id,
      columnName: "county",
      mode: "select_single",
      optionsRaw: "",
      defaultValue: "",
    };
  };
  const config = makeConfig({
    version: 5,
    content: [
      makeChart({
        id: "one",
        version: 0,
        rawSql: `SELECT county FROM "${DATASET_ID}"`,
        localFilters: [local("a"), local("b")],
      }),
      makeChart({
        id: "two",
        version: 0,
        rawSql: `SELECT county FROM "${DATASET_ID}"`,
        localFilters: [local("c")],
      }),
    ],
  });
  const result = convertAvaPageConfig({
    config,
    name: "Page",
    fields: { datasets: { [DATASET_ID]: ["county"] }, caseTypes: {} },
  });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, ...result })).toEqual([]);
  const document = {
    ...result.document,
    blocks: result.document.blocks.map((block) => {
      return block.type === "gadget" && block.id === "one"
        ? { ...block, ownFilters: [] }
        : block;
    }),
  };
  const mismatches = compareWithOldReaders({
    config,
    document,
    changes: result.changes,
  });
  expect(mismatches).toHaveLength(1);
  expect(mismatches[0]).toContain("one");
});

it("escapes a backslash before a pipe in table cells", () => {
  const page = {
    id: "1",
    name: "A\\|B",
    visibility: "private",
    version: 5,
    outcome: "numbers_may_change" as const,
    blocksBefore: {},
    blocksAfter: {},
    mismatches: [],
    changes: [
      { kind: "numbers_may_change" as const, blockId: "c", detail: "risk" },
    ],
  };
  expect(makeConversionReport([page], new Date(0))).toContain(
    "| A\\\\\\|B | c | risk |",
  );
});

it.for(["content first", "zones first"])(
  "pairs visible chart queries and filter fields with $0",
  (order) => {
    const detachedDataset = "00000000-0000-4000-8000-000000000002";
    const visible = makeChart({
      id: "visible",
      version: 0,
      vizType: "table",
      vizConfig: { vizType: "table" },
      rawSql: `SELECT county, cases FROM "${DATASET_ID}"`,
      localFilters: [{
        id: "own",
        label: "Cases",
        columnName: "cases",
        mode: "select_single",
        defaultValue: "",
        optionsRaw: "",
      }],
    });
    const detached = makeChart({
      id: "detached",
      version: 0,
      rawSql: `SELECT beds FROM "${detachedDataset}"`,
    });
    const { root, content } = makeConfig({
      version: 5,
      content: [makeFilter(), visible],
    });
    const zones = { detached: [detached] };
    const config = order === "content first"
      ? { root, content, zones }
      : { root, zones, content };
    const fields = {
      datasets: { [DATASET_ID]: ["county", "cases"], [detachedDataset]: ["beds"] },
      caseTypes: {},
    };
    const result = convertAvaPageConfig({ config, name: "Page", fields });
    assert(result.status === "converted");
    expect(compareWithOldReaders({ config, ...result, fields })).toEqual([]);

    const wrongQuery = DataPageDocument.mapBlocks(result.document, (block) => {
      return block.type === "gadget" && block.id === "visible"
        ? {
            ...block,
            settings: {
              query: { sql: `SELECT beds FROM "${detachedDataset}"` },
              columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
            },
          }
        : block;
    });
    expect(compareWithOldReaders({ config, ...result, fields, document: wrongQuery })).toEqual([
      `Missing dataset ${DATASET_ID} in chart visible`,
      `Unexpected dataset ${detachedDataset} in chart visible`,
    ]);

    const wrongField = DataPageDocument.mapBlocks(result.document, (block) => {
      return block.type === "gadget" && block.id === "visible"
        ? {
            ...block,
            ownFilters: block.ownFilters?.map((filter) => {
              return { ...filter, targets: [{ datasetId: DATASET_ID, columnName: "county" }] };
            }),
          }
        : block;
    });
    expect(compareWithOldReaders({ config, ...result, fields, document: wrongField })).toEqual([
      "Missing filter field cases (local own on visible)",
    ]);
  },
);

it.for([
  { version: 0, rawSql: "" },
  { version: 0, rawSql: "  " },
  { version: 0, rawSql: undefined },
  { version: 1, rawSql: "" },
  { version: 1, rawSql: "  " },
  { version: 1, rawSql: undefined },
] as const)(
  "accepts a matched version $version chart with no SQL ($rawSql)",
  ({ version, rawSql }) => {
    const chart = makeChart({
      version,
      vizType: "table",
      vizConfig: { vizType: "table" },
      columnBindings: { version: 1, scopeKey: "chart", sqlKey: "", columns: [] },
    });
    const config = makeConfig({
      version: 5,
      content: [{
        ...chart,
        props: {
          ...chart.props,
          nlQuery: {
            prompt: "Unfinished chart",
            generations: [],
            ...(rawSql === undefined ? {} : { rawSql }),
          },
        },
      }],
    });
    const fields = { datasets: {}, caseTypes: {} };
    const result = convertAvaPageConfig({ config, name: "Page", fields });
    assert(result.status === "converted");

    expect(compareWithOldReaders({ config, ...result, fields })).toEqual([]);
  },
);

it("reports a one-sided query addition or loss for a matched chart", () => {
  const fields = { datasets: {}, caseTypes: {} };
  for (const [before, after, expected] of [
    ["", "SELECT 1", "Chart chart query was not compared: no readable query"],
    ["SELECT 1", "", "Converted chart chart query was not compared: no readable query"],
  ]) {
    const config = makeConfig({
      version: 5,
      content: [makeChart({ version: 0, rawSql: before })],
    });
    const result = convertAvaPageConfig({ config, name: "Page", fields });
    assert(result.status === "converted");
    const document = DataPageDocument.mapBlocks(result.document, (block) => {
      return block.type === "gadget" && block.id === "chart"
        ? {
            ...block,
            settings: {
              query: { sql: after },
              columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
            },
          }
        : block;
    });
    expect(compareWithOldReaders({ config, ...result, document, fields })).toEqual([expected]);
  }
});
