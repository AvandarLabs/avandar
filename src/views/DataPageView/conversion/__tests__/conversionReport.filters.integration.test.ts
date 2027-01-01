/** Comparisons and reports for converted pages in the Node runtime. */
import { assert, expect, it } from "vitest";
import { compareWithOldReaders } from "../compareWithOldReaders";
import { convertAvaPageConfig } from "../convertAvaPageConfig";
import {
  DATASET_ID,
  makeChart,
  makeConfig,
  makeFilter,
} from "../fixtures/makeAvaPageConfigs";

it("compares saved local IDs through their result binding and aliases", () => {
  const sql = `SELECT county AS area FROM "${DATASET_ID}"`;
  const chart = makeChart({
    id: "alias",
    rawSql: sql,
    columnBindings: {
      version: 1,
      scopeKey: "alias",
      sqlKey: sql,
      columns: [{ id: "col", name: "area", dataType: "varchar" }],
    },
    localFilters: [
      {
        id: "local",
        columnId: "col",
        label: "Area",
        mode: "select_single",
        optionsRaw: "",
        defaultValue: "",
      },
    ],
  });
  const config = makeConfig({ version: 5, content: [chart] });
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
      return block.type === "gadget" ? { ...block, ownFilters: [] } : block;
    }),
  };
  const mismatches = compareWithOldReaders({
    config,
    document,
    changes: result.changes,
  });
  expect(mismatches).toHaveLength(1);
  expect(mismatches[0]).toContain("local");
});

it("uses explicit identity for removed filters and renamed chart IDs", () => {
  const config = makeConfig({
    version: 5,
    content: [
      makeChart({ id: "same", version: 0 }),
      makeChart({ id: "same", version: 0 }),
    ],
  });
  const result = convertAvaPageConfig({
    config,
    name: "Page",
    fields: { datasets: {}, caseTypes: {} },
  });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, ...result })).toEqual([]);
  const changed = result.document.blocks.map((block) => {
    return block.type === "gadget" && block.id !== "same"
      ? { ...block, settings: { query: { sql: "" } } }
      : block;
  });
  const mismatches = compareWithOldReaders({
    config,
    document: { ...result.document, blocks: changed },
    changes: result.changes,
  });
  expect(mismatches).toHaveLength(1);
  expect(mismatches[0]).toContain(
    "Converted chart same--2 query was not compared",
  );
});

it("detects a changed alias target with the source fields", () => {
  const sql = `SELECT county AS area FROM "${DATASET_ID}"`;
  const local = {
    id: "local",
    label: "Area",
    columnName: "area",
    mode: "select_single",
    optionsRaw: "",
    defaultValue: "",
  };
  const config = makeConfig({
    version: 5,
    content: [
      makeChart({
        id: "alias",
        version: 0,
        rawSql: sql,
        localFilters: [local],
      }),
    ],
  });
  const fields = {
    datasets: { [DATASET_ID]: ["county", "other"] },
    caseTypes: {},
  };
  const result = convertAvaPageConfig({ config, name: "Page", fields });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, fields, ...result })).toEqual([]);
  const document = {
    ...result.document,
    blocks: result.document.blocks.map((block) => {
      return block.type === "gadget"
        ? {
            ...block,
            ownFilters: block.ownFilters?.map((filter) => {
              return {
                ...filter,
                targets: [{ datasetId: DATASET_ID, columnName: "other" }],
              };
            }),
          }
        : block;
    }),
  };
  const mismatches = compareWithOldReaders({
    config,
    fields,
    document,
    changes: result.changes,
  });
  expect(mismatches).toHaveLength(1);
  expect(mismatches[0]).toContain("local");
});

it("names each unreadable query without inventing dataset losses", () => {
  const config = makeConfig({
    version: 5,
    content: [
      makeChart({ id: "missing", rawSql: "" }),
      makeChart({ id: "changed" }),
    ],
  });
  const fields = { datasets: {}, caseTypes: {} };
  const result = convertAvaPageConfig({ config, name: "Page", fields });
  assert(result.status === "converted");
  const document = {
    ...result.document,
    blocks: result.document.blocks.map((block) => {
      return block.type === "gadget" && block.id === "changed"
        ? { ...block, settings: { query: { sql: "DELETE FROM things" } } }
        : block;
    }),
  };
  const mismatches = compareWithOldReaders({
    config,
    fields,
    document,
    changes: result.changes,
  });
  expect(mismatches).toHaveLength(3);
  expect(mismatches.join(" ")).toContain(
    "Chart missing query was not compared",
  );
  expect(mismatches.join(" ")).toContain(
    "Converted chart missing query was not compared",
  );
  expect(mismatches.join(" ")).toContain(
    "Converted chart changed query was not compared",
  );
  expect(mismatches.join(" ")).not.toContain(DATASET_ID);
});

it("credits only merged targets when a partially merged page filter is deleted", () => {
  const otherId = "00000000-0000-4000-8000-000000000099";
  const fields = {
    datasets: { [DATASET_ID]: ["county"], [otherId]: ["county"] },
    caseTypes: {},
  };
  const config = makeConfig({
    version: 5,
    content: [
      makeFilter({
        id: "filter-a",
        filterId: "a",
        label: "A",
        defaultValue: "",
      }),
      makeFilter({
        id: "filter-b",
        filterId: "b",
        label: "B",
        defaultValue: "Kern",
      }),
      makeChart({
        id: "first",
        version: 0,
        rawSql: `SELECT county FROM "${DATASET_ID}"`,
      }),
      makeChart({
        id: "third",
        version: 0,
        rawSql: `SELECT county FROM "${DATASET_ID}"`,
        globalFilterSubscription: {
          mode: "selected",
          subscribedFilterIds: ["a"],
        },
      }),
      makeChart({
        id: "second",
        version: 0,
        rawSql: `SELECT county FROM "${otherId}"`,
        globalFilterSubscription: {
          mode: "selected",
          subscribedFilterIds: ["a"],
        },
      }),
    ],
  });
  const result = convertAvaPageConfig({ config, name: "Page", fields });
  assert(result.status === "converted");
  expect(
    result.document.filters.find((filter) => {
      return filter.id === "a";
    })?.targets,
  ).toEqual([{ datasetId: otherId, columnName: "county" }]);
  expect(compareWithOldReaders({ config, fields, ...result })).toEqual([]);
  const document = {
    ...result.document,
    filters: result.document.filters.filter((filter) => {
      return filter.id !== "a";
    }),
  };
  const mismatches = compareWithOldReaders({
    config,
    fields,
    document,
    changes: result.changes,
  });
  expect(mismatches).toHaveLength(1);
  expect(mismatches[0]).toContain("page a");
});

it("credits a complete merge when the losing filter has no remaining control", () => {
  const fields = { datasets: { [DATASET_ID]: ["county"] }, caseTypes: {} };
  const config = makeConfig({
    version: 5,
    content: [
      makeFilter({
        id: "filter-a",
        filterId: "a",
        label: "A",
        defaultValue: "",
      }),
      makeFilter({
        id: "filter-b",
        filterId: "b",
        label: "B",
        defaultValue: "Kern",
      }),
      makeChart({
        id: "chart",
        version: 0,
        rawSql: `SELECT county FROM "${DATASET_ID}"`,
      }),
    ],
  });
  const result = convertAvaPageConfig({ config, name: "Page", fields });
  assert(result.status === "converted");
  expect(
    result.document.filters.map((filter) => {
      return filter.id;
    }),
  ).toEqual(["b"]);
  expect(compareWithOldReaders({ config, fields, ...result })).toEqual([]);
});
