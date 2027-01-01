import { prop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope.ts";
import { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices.ts";
import { makeChartSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/__tests__/makeChartSettings.testUtils.ts";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types.ts";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";
const M = "44444444-4444-4444-8444-444444444444";

const COUNTY = multi({
  id: "f1",
  label: "County",
  targets: [{ datasetId: A, columnName: "county" }],
  defaults: ["Kern"],
});
const FIELDS: SourceFields = {
  datasets: {
    [A]: ["county", "month", "cases"],
    [B]: ["beds"],
    [C]: ["County"],
  },
  caseTypes: {},
};

function multi(
  options: Readonly<{
    id: string;
    label: string;
    targets: DataPageDocument.FieldTarget[];
    defaults: string[];
  }>,
): Extract<DataPageDocument.Filter, { options: string[] }> {
  return { mode: "select_multi", options: [], ...options };
}

/** A chart that nobody has styled, so it stores no result columns. */
function chart(sql: string): DataPageDocument.GadgetBlock {
  return {
    type: "gadget",
    id: "block",
    kind: "chart",
    settings: makeChartSettings({ sql, resultColumnNames: [] }),
  };
}

function map(mapId: string): DataPageDocument.GadgetBlock {
  return {
    type: "gadget",
    id: "block",
    kind: "map",
    settings: {
      mapId,
      view: { type: "saved" },
      showLegend: true,
      isInteractive: true,
    },
  };
}

/** Reads a block's scope with every filter at its stored start. */
function get({
  block,
  filters = [COUNTY],
}: {
  block: DataPageDocument.GadgetBlock;
  filters?: DataPageDocument.Filter[];
}): BlockFilterScope {
  const choices = FilterChoices.fromDefaults([
    ...filters,
    ...(block.ownFilters ?? []),
  ]);
  return BlockFilterScope.get({ block, filters, choices, fields: FIELDS });
}

describe("BlockFilterScope", () => {
  it("follows a field the chart reads from but never shows", () => {
    expect(
      get({
        block: chart(`SELECT "month", sum("cases") FROM "${A}" GROUP BY 1`),
      }).applied,
    ).toEqual([
      {
        filterId: "f1",
        label: "County",
        target: { datasetId: A, columnName: "county" },
        test: { in: ["Kern"] },
      },
    ]);
  });

  it.each([
    ["no_field", chart(`SELECT sum("beds") FROM "${B}"`)],
    [
      "turned_off",
      {
        ...chart(`SELECT sum("cases") FROM "${A}"`),
        pageFilters: "none" as const,
      },
    ],
    [
      "turned_off",
      {
        ...chart(`SELECT sum("cases") FROM "${A}"`),
        pageFilters: { except: ["f1"] },
      },
    ],
    [
      "totals_only",
      chart(`SELECT sum("cases") AS "cases" FROM "${A}" GROUP BY ALL`),
    ],
    ["not_supported", map(M)],
    // The dataset has "County", which the filter does not target.
    ["not_linked", chart(`SELECT count(*) AS "n" FROM "${C}"`)],
    [
      "own_filter",
      {
        ...chart(`SELECT sum("cases") FROM "${A}"`),
        ownFilters: [{ ...COUNTY, id: "own", defaults: [] }],
      },
    ],
  ])("says %s", (reason, block) => {
    expect(get({ block })).toEqual({
      applied: [],
      skipped: [{ filterId: "f1", label: "County", reason }],
    });
  });

  it("says the data has no such field even when also turned off", () => {
    const block = {
      ...chart(`SELECT sum("beds") FROM "${B}"`),
      pageFilters: "none" as const,
    };

    expect(get({ block }).skipped[0]?.reason).toBe("no_field");
  });

  it("says nothing about a filter that keeps every row", () => {
    expect(
      get({
        block: chart(`SELECT sum("beds") FROM "${B}"`),
        filters: [{ ...COUNTY, defaults: [] }],
      }),
    ).toEqual(BlockFilterScope.empty);
  });

  it("says nothing about a block it cannot open", () => {
    expect(get({ block: { ...map(M), settings: {} } })).toEqual(
      BlockFilterScope.empty,
    );
  });

  it.each([
    ["a chart with no query", chart("")],
    [
      "a number with no query",
      { ...chart(""), kind: "number", settings: { query: { sql: "" } } },
    ],
    [
      "a map with no map chosen",
      {
        ...map(M),
        settings: {
          view: { type: "saved" },
          showLegend: true,
          isInteractive: true,
        },
      },
    ],
  ])("says nothing about %s", (_, block) => {
    expect(get({ block })).toEqual(BlockFilterScope.empty);
  });

  it.each([
    ["chart", chart("SELECT 1")],
    [
      "number",
      {
        ...chart(""),
        kind: "number",
        settings: { query: { sql: "SELECT 1" } },
      },
    ],
  ])("says a %s reading no dataset has no such field", (_, block) => {
    expect(get({ block }).skipped).toEqual([
      { filterId: "f1", label: "County", reason: "no_field" },
    ]);
  });

  it("names a block's own filter before the turned off page filter", () => {
    const block = {
      ...chart(`SELECT sum("cases") FROM "${A}"`),
      pageFilters: "none" as const,
      ownFilters: [{ ...COUNTY, id: "own", defaults: [] }],
    };

    expect(get({ block }).skipped).toEqual([
      { filterId: "f1", label: "County", reason: "own_filter" },
    ]);
  });

  it("applies a block's own filter whatever the page does", () => {
    const block = {
      ...chart(`SELECT sum("cases") FROM "${A}"`),
      pageFilters: "none" as const,
      ownFilters: [{ ...COUNTY, id: "own" }],
    };

    expect(get({ block, filters: [] }).applied.map(prop("filterId"))).toEqual([
      "own",
    ]);
  });

  it("says why a block cannot follow its own filter", () => {
    const block = {
      ...chart(`SELECT sum("beds") FROM "${B}"`),
      ownFilters: [{ ...COUNTY, id: "own" }],
    };

    expect(get({ block, filters: [] })).toEqual({
      applied: [],
      skipped: [{ filterId: "own", label: "County", reason: "no_field" }],
    });
  });

  it("applies one filter to both datasets of a chart that joins them", () => {
    const both = {
      ...COUNTY,
      targets: [
        { datasetId: A, columnName: "county" },
        { datasetId: C, columnName: "County" },
      ],
    };
    const joined = chart(
      `SELECT count(*) AS "n" FROM "${A}" a ` +
        `JOIN "${C}" c ON a."county" = c."County"`,
    );

    expect(
      get({ block: joined, filters: [both] }).applied.map(prop("target")),
    ).toEqual(both.targets);
    expect(get({ block: joined, filters: [both] }).skipped).toEqual([]);
  });

  it("follows through the one dataset of a join the filter reads", () => {
    const joined = chart(
      `SELECT count(*) AS "n" FROM "${A}" a ` +
        `JOIN "${C}" c ON a."county" = c."County"`,
    );

    expect(get({ block: joined }).applied.map(prop("target"))).toEqual(
      COUNTY.targets,
    );
    expect(get({ block: joined }).skipped).toEqual([]);
  });

  it("leaves a page filter out when its own covers one of its fields", () => {
    const both = {
      ...COUNTY,
      targets: [
        { datasetId: A, columnName: "county" },
        { datasetId: C, columnName: "County" },
      ],
    };
    const block = {
      ...chart(
        `SELECT count(*) AS "n" FROM "${A}" a ` +
          `JOIN "${C}" c ON a."county" = c."County"`,
      ),
      ownFilters: [{ ...COUNTY, id: "own", defaults: [] }],
    };

    expect(get({ block, filters: [both] })).toEqual({
      applied: [],
      skipped: [{ filterId: "f1", label: "County", reason: "own_filter" }],
    });
  });

  it("reads the choice of a block's own filter like any other", () => {
    const own = { ...COUNTY, id: "own" };
    const block = {
      ...chart(`SELECT sum("cases") FROM "${A}"`),
      ownFilters: [own],
    };
    const scope = BlockFilterScope.get({
      block,
      filters: [],
      choices: { own: { in: ["Alpine"] } },
      fields: FIELDS,
    });

    expect(scope.applied[0]?.test).toEqual({ in: ["Alpine"] });
  });
});
