import { describe, expect, it } from "vitest";
import { DataPageSliceBuilder } from "@/clients/dataPages/DataPageSliceBuilder/DataPageSliceBuilder";

describe("getPageFilterColumnsFromDataPageConfig", () => {
  it("reads Filter block column names in nested content and zones", () => {
    expect(
      DataPageSliceBuilder.getPageFilterColumnsFromDataPageConfig({
        root: { props: {} },
        content: [
          {
            type: "Filter",
            props: {
              filterId: "county",
              label: "County",
              columnName: "County",
              mode: "select_single",
              optionsRaw: "Alpine,Kern",
              defaultValue: "",
            },
          },
          {
            type: "Section",
            props: {
              content: [
                {
                  type: "Card",
                  props: {
                    content: [
                      { type: "Filter", props: { columnName: "onset" } },
                    ],
                  },
                },
              ],
            },
          },
        ],
        zones: {
          "legacy:content": [
            { type: "Filter", props: { columnName: "cases" } },
          ],
        },
      }),
    ).toEqual(["County", "onset", "cases"]);
  });

  it("reads only nonempty string column names from Filter blocks", () => {
    expect(
      DataPageSliceBuilder.getPageFilterColumnsFromDataPageConfig({
        content: [
          { type: "Filter", props: { columnName: "" } },
          { type: "Filter", props: { columnName: 4 } },
          { type: "Filter", props: {} },
          { type: "Filter", props: null },
          { type: "Text", props: { columnName: "notes" } },
          {
            type: "DataViz",
            props: {
              globalFilterTargets: {
                county: { kind: "columnName", columnName: "chart_county" },
              },
            },
          },
          { type: "Filter", props: { columnName: "county" } },
        ],
      }),
    ).toEqual(["county"]);
  });

  it.each([null, undefined, {}])(
    "returns no page filter columns for an empty config %j",
    (dataPageConfig) => {
      expect(
        DataPageSliceBuilder.getPageFilterColumnsFromDataPageConfig(
          dataPageConfig,
        ),
      ).toEqual([]);
    },
  );
});
