/** Comparisons and reports for converted pages in the Node runtime. */
import { assert, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { compareWithOldReaders } from "../compareWithOldReaders";
import { makeConversionReport } from "../makeConversionReport";
import { makeConversionResultFromAvaPageConfig } from "../makeConversionResultFromAvaPageConfig";
import {
  DATASET_ID,
  MAP,
  makeChart,
  makeColumns,
  makeConfig,
  makeFilter,
  makeMap,
  makeParagraph,
  makeSidebarLayout,
} from "./makeAvaPageConfigs";

it("distinguishes hidden and visible charts that share an ID", () => {
  const otherId = "00000000-0000-4000-8000-000000000099";
  const fields = {
    datasets: { [DATASET_ID]: ["county"], [otherId]: ["county"] },
    caseTypes: {},
  };
  const config = makeConfig({
    version: 5,
    content: [
      makeColumns({
        col1: [
          makeChart({
            id: "same",
            version: 0,
            rawSql: `SELECT county FROM "${DATASET_ID}"`,
          }),
        ],
        col2: [],
        col3: [
          makeChart({
            id: "same",
            version: 0,
            rawSql: `SELECT county FROM "${otherId}"`,
          }),
        ],
      }),
    ],
  });
  const result = makeConversionResultFromAvaPageConfig({
    config,
    name: "Page",
    fields,
  });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, fields, ...result })).toEqual([]);
  const changedId = "00000000-0000-4000-8000-000000000088";
  const changed = DataPageDocument.mapBlocks(result.document, (block) => {
    return block.type === "gadget" && block.kind === "chart"
      ? {
          ...block,
          settings: { query: { sql: `SELECT county FROM "${changedId}"` } },
        }
      : block;
  });
  const drift = compareWithOldReaders({
    config,
    fields,
    document: changed,
    changes: result.changes,
  });
  expect(drift).toHaveLength(2);
  expect(drift.join(" ")).toContain(DATASET_ID);
  expect(drift.join(" ")).toContain(changedId);
  expect(drift.join(" ")).not.toContain(otherId);
  const document = { ...result.document, blocks: [] };
  const missing = compareWithOldReaders({
    config,
    fields,
    document,
    changes: result.changes,
  });
  expect(missing).toHaveLength(2);
  expect(missing.join(" ")).toContain(DATASET_ID);
  expect(missing.join(" ")).not.toContain(otherId);
  const withoutNotice = compareWithOldReaders({
    config,
    fields,
    document: result.document,
    changes: result.changes.filter((change) => {
      return change.kind !== "block_hidden";
    }),
  });
  expect(withoutNotice.join(" ")).toContain(otherId);
});

it("names each chart affected by a page filter's text pattern", () => {
  const fields = { datasets: { [DATASET_ID]: ["county"] }, caseTypes: {} };
  const config = makeConfig({
    version: 5,
    content: [
      makeFilter({
        id: "f",
        filterId: "county",
        mode: "contains",
        defaultValue: "a_%",
      }),
      ...["first", "second"].map((id) => {
        return makeChart({
          id,
          version: 0,
          rawSql: `SELECT county FROM "${DATASET_ID}"`,
        });
      }),
      makeChart({
        id: "excluded",
        version: 0,
        rawSql: `SELECT county FROM "${DATASET_ID}"`,
        globalFilterSubscription: { mode: "none", subscribedFilterIds: [] },
      }),
    ],
  });
  const result = makeConversionResultFromAvaPageConfig({
    config,
    name: "Page",
    fields,
  });
  assert(result.status === "converted");
  const page = {
    id: "1",
    name: "Page",
    visibility: "private",
    version: 5,
    outcome: "numbers_may_change" as const,
    blocksBefore: {},
    blocksAfter: {},
    mismatches: [],
    changes: result.changes,
  };
  const table =
    makeConversionReport([page], new Date(0))
      .split("## Charts whose numbers may change")[1]
      ?.split("## Charts that stop")[0] ?? "";
  expect(table).toContain("| Page | first |");
  expect(table).toContain("| Page | second |");
  expect(table).not.toContain("| Page | excluded |");
  expect(table).not.toContain("| Page |  |");
});

it("distinguishes hidden and visible maps that share an ID", () => {
  const otherMap = "00000000-0000-4000-8000-000000000099" as typeof MAP;
  const fields = { datasets: {}, caseTypes: {} };
  const config = makeConfig({
    version: 5,
    content: [
      makeColumns({
        col1: [makeMap({ id: "same", mapId: MAP })],
        col2: [],
        col3: [makeMap({ id: "same", mapId: otherMap })],
      }),
    ],
  });
  const result = makeConversionResultFromAvaPageConfig({
    config,
    name: "Page",
    fields,
  });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, fields, ...result })).toEqual([]);
  expect(
    compareWithOldReaders({
      config,
      fields,
      document: { ...result.document, blocks: [] },
      changes: result.changes,
    }),
  ).toEqual(["Missing map same"]);
  expect(
    compareWithOldReaders({
      config,
      fields,
      document: result.document,
      changes: result.changes.filter((change) => {
        return change.kind !== "block_hidden";
      }),
    }),
  ).toEqual(["Missing map same"]);
});

it("matches duplicate IDs in the converter's visible reading order", () => {
  const otherId = "00000000-0000-4000-8000-000000000099";
  const fields = {
    datasets: { [DATASET_ID]: ["county"], [otherId]: ["county"] },
    caseTypes: {},
  };
  const config = makeConfig({
    version: 5,
    content: [
      makeSidebarLayout({
        sidebarPosition: "right",
        main: [
          makeChart({
            id: "same",
            version: 0,
            rawSql: `SELECT county FROM "${DATASET_ID}"`,
          }),
        ],
        sidebar: [
          makeChart({
            id: "same",
            version: 0,
            rawSql: `SELECT county FROM "${otherId}"`,
          }),
        ],
      }),
    ],
  });
  const result = makeConversionResultFromAvaPageConfig({
    config,
    name: "Page",
    fields,
  });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, fields, ...result })).toEqual([]);
  const document = DataPageDocument.filterBlocks(result.document, (block) => {
    return block.type !== "gadget" || block.id !== "same";
  });
  const mismatches = compareWithOldReaders({
    config,
    fields,
    document,
    changes: result.changes,
  });
  expect(mismatches).toHaveLength(2);
  expect(mismatches.join(" ")).toContain(DATASET_ID);
  expect(mismatches.join(" ")).not.toContain(otherId);
});

it.each(["chart", "map"] as const)(
  "matches a chart and map that share a saved ID with the %s first",
  (first) => {
    const chart = makeChart({ id: "same" });
    const map = makeMap({ id: "same", mapId: MAP });
    const config = makeConfig({
      version: 5,
      content: first === "chart" ? [chart, map] : [map, chart],
    });
    const fields = { datasets: {}, caseTypes: {} };
    const result = makeConversionResultFromAvaPageConfig({
      config,
      name: "Page",
      fields,
    });
    assert(result.status === "converted");

    expect(compareWithOldReaders({ config, fields, ...result })).toEqual([]);

    const withoutChart = DataPageDocument.filterBlocks(
      result.document,
      (block) => {
        return block.type !== "gadget" || block.kind !== "chart";
      },
    );
    expect(
      compareWithOldReaders({
        config,
        fields,
        document: withoutChart,
        changes: result.changes,
      }),
    ).toEqual([
      "Missing chart same",
      `Missing dataset ${DATASET_ID} in chart same`,
    ]);
    const withoutMap = DataPageDocument.filterBlocks(
      result.document,
      (block) => {
        return block.type !== "gadget" || block.kind !== "map";
      },
    );
    expect(
      compareWithOldReaders({
        config,
        fields,
        document: withoutMap,
        changes: result.changes,
      }),
    ).toEqual(["Missing map same"]);
  },
);

it.each(["chart", "paragraph"] as const)(
  "matches a chart's local filter when it shares a saved block ID with a paragraph and the %s comes first",
  (first) => {
    const local = {
      id: "local",
      label: "County",
      columnName: "county",
      mode: "select_single",
      optionsRaw: "",
      defaultValue: "",
    };
    const chart = makeChart({
      id: "same",
      version: 0,
      rawSql: `SELECT county FROM "${DATASET_ID}"`,
      localFilters: [local],
    });
    const paragraph = makeParagraph({ id: "same" });
    const config = makeConfig({
      version: 5,
      content: first === "chart" ? [chart, paragraph] : [paragraph, chart],
    });
    const fields = { datasets: { [DATASET_ID]: ["county"] }, caseTypes: {} };
    const result = makeConversionResultFromAvaPageConfig({
      config,
      name: "Page",
      fields,
    });
    assert(result.status === "converted");

    expect(compareWithOldReaders({ config, fields, ...result })).toEqual([]);

    const document = DataPageDocument.mapBlocks(result.document, (block) => {
      return block.type === "gadget" ? { ...block, ownFilters: [] } : block;
    });
    expect(
      compareWithOldReaders({
        config,
        fields,
        document,
        changes: result.changes,
      }),
    ).toEqual(["Missing filter field county (local local on same)"]);
  },
);
