import { expect, it } from "vitest";
import { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import { countUnfollowedBlocks } from "@/views/DataPageView/page/filters/countUnfollowedBlocks/countUnfollowedBlocks";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

const A = "00000000-0000-4000-8000-000000000001";
const B = "00000000-0000-4000-8000-000000000002";
const COUNTY: DataPageDocument.Filter = {
  id: "county",
  label: "County",
  targets: [{ datasetId: A, columnName: "county" }],
  mode: "select_multi",
  options: [],
  defaults: [],
};

function _chart({
  id,
  sql,
}: {
  id: string;
  sql: string;
}): DataPageDocument.GadgetBlock {
  return {
    id,
    type: "gadget",
    kind: "chart",
    settings: {
      query: { sql },
      columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
    },
  };
}

function _count(
  options: Partial<Parameters<typeof countUnfollowedBlocks>[0]>,
): number {
  return countUnfollowedBlocks({
    blocks: [],
    filters: [COUNTY],
    fields: {
      datasets: { [A]: ["county"], [B]: ["district"] },
      caseTypes: {},
    },
    choices: { county: { in: ["Kern"] } },
    filterId: "county",
    getResult: () => {
      return undefined;
    },
    ...options,
  });
}

/** A chart whose SQL cannot be read, so its result says what it can follow. */
const UNREADABLE = _chart({
  id: "unreadable",
  sql: `SELECT "county", count(*) AS n FROM "${A}" GROUP BY ALL`,
});

it("counts the blocks that cannot follow one filter", () => {
  expect(
    _count({
      blocks: [
        _chart({ id: "chartA", sql: `SELECT count(*) AS n FROM "${A}"` }),
        _chart({ id: "chartB", sql: `SELECT count(*) AS n FROM "${B}"` }),
      ],
    }),
  ).toBe(1);
});

it("matches a chart that cannot be read to its result", () => {
  expect(
    _count({
      blocks: [UNREADABLE],
      getResult: () => {
        return {
          ...QueryResult.makeEmpty(),
          columns: ["county", "n"].map((name) => {
            return { name, dataType: "varchar" };
          }),
          data: [{}],
          numRows: 1,
        };
      },
    }),
  ).toBe(0);
});

it("does not count a chart before its result says what it can follow", () => {
  expect(_count({ blocks: [UNREADABLE] })).toBe(0);
});
