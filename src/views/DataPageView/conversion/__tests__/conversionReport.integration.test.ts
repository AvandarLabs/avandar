/** Comparisons and reports for converted pages in the Node runtime. */
import { assert, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { convertAvaPageConfig } from "../convertAvaPageConfig";
import { compareWithOldReaders } from "../compareWithOldReaders";
import { makeConversionReport } from "../makeConversionReport";
import { DATASET_ID, MAP, makeChart, makeColumns, makeConfig, makeFilter, makeMap, makeOldPage, makeParagraph, makeSidebarLayout } from "../fixtures/makeAvaPageConfigs";

it("compares an upgraded V0 page and reports a removed chart and dataset", () => {
  const config = makeOldPage(undefined);
  const result = convertAvaPageConfig({ config, name: "Page", fields: { datasets: { [DATASET_ID]: ["month", "cases"] }, caseTypes: {} } });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, ...result })).toEqual([]);
  const document = { ...result.document, blocks: [] };
  const mismatches = compareWithOldReaders({ config, document, changes: [] });
  expect(mismatches.filter((value) => value.startsWith("Missing chart"))).toHaveLength(2);
  expect(mismatches.filter((value) => value.includes(DATASET_ID))).toHaveLength(2);
});

it("reports totals, escaped names, and changes by severity", () => {
  const base = { id: "1", name: "One|\nTwo", visibility: "private", version: 5, blocksBefore: {}, blocksAfter: {}, mismatches: [], changes: [] };
  const report = makeConversionReport([
    { ...base, outcome: "same" },
    { ...base, id: "2", outcome: "numbers_may_change", changes: [{ kind: "numbers_may_change", blockId: "chart", detail: "Different numbers" }, { kind: "filter_not_followed", blockId: "chart", detail: "Stops" }, { kind: "filter_merged", detail: "Kept A over B" }, { kind: "filter_kept_in_query", blockId: "chart", detail: "Computed" }] },
    { ...base, id: "3", outcome: "failed", failure: "Invalid" },
  ], new Date("2026-01-01T00:00:00Z"));
  expect(report).toContain("3 pages");
  expect(report).toContain("One\\| Two");
  expect(report).toContain("Different numbers");
  expect(report).toContain("Stops");
  expect(report).toContain("Kept A over B");
  expect(report).toContain("Computed column charts: 1");
  expect(report.indexOf("failed")).toBeLessThan(report.lastIndexOf("same"));
});


it("attributes hidden charts and their datasets to the hidden block", () => {
  const config = makeConfig({ version: 5, content: [makeColumns({ col1: [], col2: [], col3: [makeChart({ id: "hidden" })] })] });
  const result = convertAvaPageConfig({ config, name: "Page", fields: { datasets: {}, caseTypes: {} } });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, ...result })).toEqual([]);
  expect(compareWithOldReaders({ config, document: result.document, changes: [] })).toHaveLength(2);
});

it("keeps comparing other charts when a query is not analyzable", () => {
  const config = makeConfig({ version: 5, content: [makeChart({ id: "bad", rawSql: "DELETE FROM things" }), makeChart({ id: "good" })] });
  const result = convertAvaPageConfig({ config, name: "Page", fields: { datasets: {}, caseTypes: {} } });
  assert(result.status === "converted");
  const document = { ...result.document, blocks: result.document.blocks.filter((block) => block.type !== "gadget" || block.id !== "good") };
  const mismatches = compareWithOldReaders({ config, document, changes: [] });
  expect(mismatches).toHaveLength(4);
  expect(mismatches.join(" ")).toContain("bad query was not compared");
  expect(mismatches.join(" ")).toContain("Converted chart bad query was not compared");
  expect(mismatches.join(" ")).toContain("Missing chart good");
  expect(mismatches.join(" ")).toContain(DATASET_ID);
});


it("compares map IDs and filter fields, respecting reported losses", () => {
  const config = makeConfig({ version: 5, content: [makeMap(), makeFilter(), makeChart({ version: 0, rawSql: `SELECT county FROM "${DATASET_ID}"` })] });
  const result = convertAvaPageConfig({ config, name: "Page", fields: { datasets: { [DATASET_ID]: ["county"] }, caseTypes: {} } });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, ...result })).toEqual([]);
  const document = { ...result.document, filters: [], blocks: result.document.blocks.filter((block) => block.type !== "gadget" || block.kind !== "map") };
  const mismatches = compareWithOldReaders({ config, document, changes: [] });
  expect(mismatches).toHaveLength(2);
  expect(mismatches.join(" ")).toContain("Missing map map");
  expect(mismatches.join(" ")).toContain("Missing filter field county");
});

it("compares datasets per chart even when another chart retains the old dataset", () => {
  const secondId = "00000000-0000-4000-8000-000000000099";
  const config = makeConfig({ version: 5, content: [makeChart({ id: "one" }), makeChart({ id: "two" })] });
  const result = convertAvaPageConfig({ config, name: "Page", fields: { datasets: {}, caseTypes: {} } });
  assert(result.status === "converted");
  const document = { ...result.document, blocks: result.document.blocks.map((block) => block.type === "gadget" && block.id === "one" ? { ...block, settings: { query: { sql: `SELECT * FROM "${secondId}"` } } } : block) };
  const mismatches = compareWithOldReaders({ config, document, changes: [] });
  expect(mismatches).toHaveLength(2);
  expect(mismatches.join(" ")).toContain(DATASET_ID);
  expect(mismatches.join(" ")).toContain(secondId);
});

it("does not let another chart's own filter hide a missing local filter", () => {
  const local = (id: string) => ({ id, label: id, columnName: "county", mode: "select_single", optionsRaw: "", defaultValue: "" });
  const config = makeConfig({ version: 5, content: [makeChart({ id: "one", version: 0, rawSql: `SELECT county FROM "${DATASET_ID}"`, localFilters: [local("a"), local("b")] }), makeChart({ id: "two", version: 0, rawSql: `SELECT county FROM "${DATASET_ID}"`, localFilters: [local("c")] })] });
  const result = convertAvaPageConfig({ config, name: "Page", fields: { datasets: { [DATASET_ID]: ["county"] }, caseTypes: {} } });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, ...result })).toEqual([]);
  const document = { ...result.document, blocks: result.document.blocks.map((block) => block.type === "gadget" && block.id === "one" ? { ...block, ownFilters: [] } : block) };
  const mismatches = compareWithOldReaders({ config, document, changes: result.changes });
  expect(mismatches).toHaveLength(1);
  expect(mismatches[0]).toContain("one");
});

it("escapes a backslash before a pipe in table cells", () => {
  const page = { id: "1", name: "A\\|B", visibility: "private", version: 5, outcome: "numbers_may_change" as const, blocksBefore: {}, blocksAfter: {}, mismatches: [], changes: [{ kind: "numbers_may_change" as const, blockId: "c", detail: "risk" }] };
  expect(makeConversionReport([page], new Date(0))).toContain("| A\\\\\\|B | c | risk |");
});


it("compares saved local IDs through their result binding and aliases", () => {
  const sql = `SELECT county AS area FROM "${DATASET_ID}"`;
  const chart = makeChart({ id: "alias", rawSql: sql, columnBindings: { version: 1, scopeKey: "alias", sqlKey: sql, columns: [{ id: "col", name: "area", dataType: "varchar" }] }, localFilters: [{ id: "local", columnId: "col", label: "Area", mode: "select_single", optionsRaw: "", defaultValue: "" }] });
  const config = makeConfig({ version: 5, content: [chart] });
  const result = convertAvaPageConfig({ config, name: "Page", fields: { datasets: { [DATASET_ID]: ["county"] }, caseTypes: {} } });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, ...result })).toEqual([]);
  const document = { ...result.document, blocks: result.document.blocks.map((block) => block.type === "gadget" ? { ...block, ownFilters: [] } : block) };
  const mismatches = compareWithOldReaders({ config, document, changes: result.changes });
  expect(mismatches).toHaveLength(1);
  expect(mismatches[0]).toContain("local");
});

it("uses explicit identity for removed filters and renamed chart IDs", () => {
  const config = makeConfig({ version: 5, content: [makeChart({ id: "same", version: 0 }), makeChart({ id: "same", version: 0 })] });
  const result = convertAvaPageConfig({ config, name: "Page", fields: { datasets: {}, caseTypes: {} } });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, ...result })).toEqual([]);
  const changed = result.document.blocks.map((block) => block.type === "gadget" && block.id !== "same" ? { ...block, settings: { query: { sql: "" } } } : block);
  const mismatches = compareWithOldReaders({ config, document: { ...result.document, blocks: changed }, changes: result.changes });
  expect(mismatches).toHaveLength(1);
  expect(mismatches[0]).toContain("Converted chart same--2 query was not compared");
});


it("detects a changed alias target with the source fields", () => {
  const sql = `SELECT county AS area FROM "${DATASET_ID}"`;
  const local = { id: "local", label: "Area", columnName: "area", mode: "select_single", optionsRaw: "", defaultValue: "" };
  const config = makeConfig({ version: 5, content: [makeChart({ id: "alias", version: 0, rawSql: sql, localFilters: [local] })] });
  const fields = { datasets: { [DATASET_ID]: ["county", "other"] }, caseTypes: {} };
  const result = convertAvaPageConfig({ config, name: "Page", fields });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, fields, ...result })).toEqual([]);
  const document = { ...result.document, blocks: result.document.blocks.map((block) => block.type === "gadget" ? { ...block, ownFilters: block.ownFilters?.map((filter) => ({ ...filter, targets: [{ datasetId: DATASET_ID, columnName: "other" }] })) } : block) };
  const mismatches = compareWithOldReaders({ config, fields, document, changes: result.changes });
  expect(mismatches).toHaveLength(1);
  expect(mismatches[0]).toContain("local");
});

it("names each unreadable query without inventing dataset losses", () => {
  const config = makeConfig({ version: 5, content: [makeChart({ id: "missing", rawSql: "" }), makeChart({ id: "changed" })] });
  const fields = { datasets: {}, caseTypes: {} };
  const result = convertAvaPageConfig({ config, name: "Page", fields });
  assert(result.status === "converted");
  const document = { ...result.document, blocks: result.document.blocks.map((block) => block.type === "gadget" && block.id === "changed" ? { ...block, settings: { query: { sql: "DELETE FROM things" } } } : block) };
  const mismatches = compareWithOldReaders({ config, fields, document, changes: result.changes });
  expect(mismatches).toHaveLength(3);
  expect(mismatches.join(" ")).toContain("Chart missing query was not compared");
  expect(mismatches.join(" ")).toContain("Converted chart missing query was not compared");
  expect(mismatches.join(" ")).toContain("Converted chart changed query was not compared");
  expect(mismatches.join(" ")).not.toContain(DATASET_ID);
});

it("credits only merged targets when a partially merged page filter is deleted", () => {
  const otherId = "00000000-0000-4000-8000-000000000099";
  const fields = { datasets: { [DATASET_ID]: ["county"], [otherId]: ["county"] }, caseTypes: {} };
  const config = makeConfig({ version: 5, content: [
    makeFilter({ id: "filter-a", filterId: "a", label: "A", defaultValue: "" }),
    makeFilter({ id: "filter-b", filterId: "b", label: "B", defaultValue: "Kern" }),
    makeChart({ id: "first", version: 0, rawSql: `SELECT county FROM "${DATASET_ID}"` }),
    makeChart({ id: "second", version: 0, rawSql: `SELECT county FROM "${otherId}"`, globalFilterSubscription: { mode: "selected", subscribedFilterIds: ["a"] } }),
  ] });
  const result = convertAvaPageConfig({ config, name: "Page", fields });
  assert(result.status === "converted");
  expect(result.document.filters.find((filter) => filter.id === "a")?.targets).toEqual([{ datasetId: otherId, columnName: "county" }]);
  expect(compareWithOldReaders({ config, fields, ...result })).toEqual([]);
  const document = { ...result.document, filters: result.document.filters.filter((filter) => filter.id !== "a") };
  const mismatches = compareWithOldReaders({ config, fields, document, changes: result.changes });
  expect(mismatches).toHaveLength(1);
  expect(mismatches[0]).toContain("page a");
});

it("credits a complete merge when the losing filter has no remaining control", () => {
  const fields = { datasets: { [DATASET_ID]: ["county"] }, caseTypes: {} };
  const config = makeConfig({ version: 5, content: [
    makeFilter({ id: "filter-a", filterId: "a", label: "A", defaultValue: "" }),
    makeFilter({ id: "filter-b", filterId: "b", label: "B", defaultValue: "Kern" }),
    makeChart({ id: "chart", version: 0, rawSql: `SELECT county FROM "${DATASET_ID}"` }),
  ] });
  const result = convertAvaPageConfig({ config, name: "Page", fields });
  assert(result.status === "converted");
  expect(result.document.filters.map((filter) => filter.id)).toEqual(["b"]);
  expect(compareWithOldReaders({ config, fields, ...result })).toEqual([]);
});

it("distinguishes hidden and visible charts that share an ID", () => {
  const otherId = "00000000-0000-4000-8000-000000000099";
  const fields = { datasets: { [DATASET_ID]: ["county"], [otherId]: ["county"] }, caseTypes: {} };
  const config = makeConfig({ version: 5, content: [makeColumns({ col1: [makeChart({ id: "same", version: 0, rawSql: `SELECT county FROM "${DATASET_ID}"` })], col2: [], col3: [makeChart({ id: "same", version: 0, rawSql: `SELECT county FROM "${otherId}"` })] })] });
  const result = convertAvaPageConfig({ config, name: "Page", fields });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, fields, ...result })).toEqual([]);
  const changedId = "00000000-0000-4000-8000-000000000088";
  const changed = DataPageDocument.mapBlocks(result.document, (block) => block.type === "gadget" && block.kind === "chart" ? { ...block, settings: { query: { sql: `SELECT county FROM "${changedId}"` } } } : block);
  const drift = compareWithOldReaders({ config, fields, document: changed, changes: result.changes });
  expect(drift).toHaveLength(2);
  expect(drift.join(" ")).toContain(DATASET_ID);
  expect(drift.join(" ")).toContain(changedId);
  expect(drift.join(" ")).not.toContain(otherId);
  const document = { ...result.document, blocks: [] };
  const missing = compareWithOldReaders({ config, fields, document, changes: result.changes });
  expect(missing).toHaveLength(2);
  expect(missing.join(" ")).toContain(DATASET_ID);
  expect(missing.join(" ")).not.toContain(otherId);
  const withoutNotice = compareWithOldReaders({ config, fields, document: result.document, changes: result.changes.filter((change) => change.kind !== "block_hidden") });
  expect(withoutNotice.join(" ")).toContain(otherId);
});

it("names each chart affected by a page filter's text pattern", () => {
  const fields = { datasets: { [DATASET_ID]: ["county"] }, caseTypes: {} };
  const config = makeConfig({ version: 5, content: [
    makeFilter({ id: "f", filterId: "county", mode: "contains", defaultValue: "a_%" }),
    ...["first", "second"].map((id) => makeChart({ id, version: 0, rawSql: `SELECT county FROM "${DATASET_ID}"` })),
    makeChart({ id: "excluded", version: 0, rawSql: `SELECT county FROM "${DATASET_ID}"`, globalFilterSubscription: { mode: "none", subscribedFilterIds: [] } }),
  ] });
  const result = convertAvaPageConfig({ config, name: "Page", fields });
  assert(result.status === "converted");
  const page = { id: "1", name: "Page", visibility: "private", version: 5, outcome: "numbers_may_change" as const, blocksBefore: {}, blocksAfter: {}, mismatches: [], changes: result.changes };
  const table = makeConversionReport([page], new Date(0)).split("## Charts whose numbers may change")[1]?.split("## Charts that stop")[0] ?? "";
  expect(table).toContain("| Page | first |");
  expect(table).toContain("| Page | second |");
  expect(table).not.toContain("| Page | excluded |");
  expect(table).not.toContain("| Page |  |");
});


it("distinguishes hidden and visible maps that share an ID", () => {
  const otherMap = "00000000-0000-4000-8000-000000000099" as typeof MAP;
  const fields = { datasets: {}, caseTypes: {} };
  const config = makeConfig({ version: 5, content: [makeColumns({ col1: [makeMap({ id: "same", mapId: MAP })], col2: [], col3: [makeMap({ id: "same", mapId: otherMap })] })] });
  const result = convertAvaPageConfig({ config, name: "Page", fields });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, fields, ...result })).toEqual([]);
  expect(compareWithOldReaders({ config, fields, document: { ...result.document, blocks: [] }, changes: result.changes })).toEqual(["Missing map same"]);
  expect(compareWithOldReaders({ config, fields, document: result.document, changes: result.changes.filter((change) => change.kind !== "block_hidden") })).toEqual(["Missing map same"]);
});


it("matches duplicate IDs in the converter's visible reading order", () => {
  const otherId = "00000000-0000-4000-8000-000000000099";
  const fields = { datasets: { [DATASET_ID]: ["county"], [otherId]: ["county"] }, caseTypes: {} };
  const config = makeConfig({ version: 5, content: [makeSidebarLayout({ sidebarPosition: "right", main: [makeChart({ id: "same", version: 0, rawSql: `SELECT county FROM "${DATASET_ID}"` })], sidebar: [makeChart({ id: "same", version: 0, rawSql: `SELECT county FROM "${otherId}"` })] })] });
  const result = convertAvaPageConfig({ config, name: "Page", fields });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, fields, ...result })).toEqual([]);
  const document = DataPageDocument.filterBlocks(result.document, (block) => block.type !== "gadget" || block.id !== "same");
  const mismatches = compareWithOldReaders({ config, fields, document, changes: result.changes });
  expect(mismatches).toHaveLength(2);
  expect(mismatches.join(" ")).toContain(DATASET_ID);
  expect(mismatches.join(" ")).not.toContain(otherId);
});

it.each(["chart", "map"] as const)(
  "matches a chart and map that share a saved ID with the %s first",
  (first) => {
    const chart = makeChart({ id: "same" });
    const map = makeMap({ id: "same", mapId: MAP });
    const config = makeConfig({ version: 5, content: first === "chart" ? [chart, map] : [map, chart] });
    const fields = { datasets: {}, caseTypes: {} };
    const result = convertAvaPageConfig({ config, name: "Page", fields });
    assert(result.status === "converted");

    expect(compareWithOldReaders({ config, fields, ...result })).toEqual([]);

    const withoutChart = DataPageDocument.filterBlocks(result.document, (block) => block.type !== "gadget" || block.kind !== "chart");
    expect(compareWithOldReaders({ config, fields, document: withoutChart, changes: result.changes })).toEqual([
      "Missing chart same",
      `Missing dataset ${DATASET_ID} in chart same`,
    ]);
    const withoutMap = DataPageDocument.filterBlocks(result.document, (block) => block.type !== "gadget" || block.kind !== "map");
    expect(compareWithOldReaders({ config, fields, document: withoutMap, changes: result.changes })).toEqual(["Missing map same"]);
  },
);

it.each(["chart", "paragraph"] as const)(
  "matches a chart's local filter when it shares a saved block ID with a paragraph and the %s comes first",
  (first) => {
    const local = { id: "local", label: "County", columnName: "county", mode: "select_single", optionsRaw: "", defaultValue: "" };
    const chart = makeChart({ id: "same", version: 0, rawSql: `SELECT county FROM "${DATASET_ID}"`, localFilters: [local] });
    const paragraph = makeParagraph({ id: "same" });
    const config = makeConfig({ version: 5, content: first === "chart" ? [chart, paragraph] : [paragraph, chart] });
    const fields = { datasets: { [DATASET_ID]: ["county"] }, caseTypes: {} };
    const result = convertAvaPageConfig({ config, name: "Page", fields });
    assert(result.status === "converted");

    expect(compareWithOldReaders({ config, fields, ...result })).toEqual([]);

    const document = DataPageDocument.mapBlocks(result.document, (block) => block.type === "gadget" ? { ...block, ownFilters: [] } : block);
    expect(compareWithOldReaders({ config, fields, document, changes: result.changes })).toEqual(["Missing filter field county (local local on same)"]);
  },
);
