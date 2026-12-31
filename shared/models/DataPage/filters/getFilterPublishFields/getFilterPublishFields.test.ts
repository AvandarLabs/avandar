import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import { getFilterPublishFields } from "$/models/DataPage/filters/getFilterPublishFields/getFilterPublishFields.ts";
import { makeChartSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/__tests__/makeChartSettings.testUtils.ts";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types.ts";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

const FIELDS: SourceFields = {
  datasets: { [A]: ["county", "sex", "cases"], [B]: ["county", "beds"] },
  caseTypes: {},
};

/** A filter that starts at "All", so it is not in use on the page. */
function filter(
  id: string,
  targets: DataPageDocument.FieldTarget[],
): DataPageDocument.Filter {
  return {
    mode: "select_multi",
    id,
    label: id,
    targets,
    options: [],
    defaults: [],
  };
}

function chart(
  id: string,
  sql: string,
  options: Readonly<
    Pick<DataPageDocument.GadgetBlock, "pageFilters" | "ownFilters">
  > = {},
): DataPageDocument.GadgetBlock {
  return {
    type: "gadget",
    id,
    kind: "chart",
    settings: makeChartSettings({ sql, resultColumnNames: [] }),
    ...options,
  };
}

const COUNTY = filter("county", [
  { datasetId: A, columnName: "county" },
  { datasetId: B, columnName: "county" },
]);

function getFields(
  filters: DataPageDocument.Filter[],
  blocks: DataPageDocument.GadgetBlock[],
): ReturnType<typeof getFilterPublishFields> {
  return getFilterPublishFields({
    document: { ...DataPageDocument.makeEmpty(), filters, blocks },
    fields: FIELDS,
  });
}

describe("getFilterPublishFields", () => {
  it("lists only the fields that a block follows a filter on", () => {
    const blocks = [
      chart("chartA", `SELECT sum("cases") FROM "${A}"`),
      chart("chartB", `SELECT sum("beds") FROM "${B}"`, {
        pageFilters: { except: ["county"] },
      }),
      chart("chartOwn", `SELECT count(*) AS "n" FROM "${A}"`, {
        pageFilters: "none",
        ownFilters: [filter("own", [{ datasetId: A, columnName: "sex" }])],
      }),
    ];

    expect(getFields([COUNTY], blocks)).toEqual([
      {
        target: { datasetId: A, columnName: "county" },
        filterIds: ["county"],
        blockIds: ["chartA"],
      },
      {
        target: { datasetId: A, columnName: "sex" },
        filterIds: ["own"],
        blockIds: ["chartOwn"],
      },
    ]);
  });

  it("lists a field once with every filter and block that reads it", () => {
    const sql = `SELECT sum("cases") FROM "${A}"`;
    const again = filter("again", [{ datasetId: A, columnName: "county" }]);

    expect(
      getFields([COUNTY, again], [chart("one", sql), chart("two", sql)]),
    ).toEqual([
      {
        target: { datasetId: A, columnName: "county" },
        filterIds: ["county", "again"],
        blockIds: ["one", "two"],
      },
    ]);
  });
});
