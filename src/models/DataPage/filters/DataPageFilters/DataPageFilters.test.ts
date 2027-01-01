import { prop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import { DataPageFilters } from "@/models/DataPage/filters/DataPageFilters/DataPageFilters";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType.ts";

const A = "dataset-a";
const B = "dataset-b";

function multi(
  defaults: string[],
): Extract<
  DataPageDocument.Filter,
  { mode: "select_single" | "select_multi" }
> {
  return {
    id: "f",
    label: "County",
    targets: [{ datasetId: A, columnName: "county" }],
    keepOutOfLinks: true,
    mode: "select_multi",
    options: ["Kern", "Alpine"],
    defaults,
  };
}

function make(
  options: Readonly<{ dataType: AvaDataType.T; distinctCount?: number }>,
): DataPageDocument.Filter {
  return DataPageFilters.makeForField({
    id: "f",
    distinctCount: options.distinctCount,
    field: {
      label: "county",
      dataType: options.dataType,
      target: { datasetId: A, columnName: "county" },
    },
  });
}

describe("DataPageFilters", () => {
  it("lists a field once per dataset, the data used most first", () => {
    const fields = DataPageFilters.getFilterableFields({
      datasets: [
        {
          datasetId: B,
          uses: 1,
          columns: [{ name: "County", dataType: "varchar" }],
        },
        {
          datasetId: A,
          uses: 3,
          columns: [{ name: "county", dataType: "varchar" }],
        },
      ],
    });

    expect(fields.map(prop("target"))).toEqual([
      { datasetId: A, columnName: "county" },
      { datasetId: B, columnName: "County" },
    ]);
  });

  it("follows only the data it was chosen from, until more is added", () => {
    const filter = make({ dataType: "varchar", distinctCount: 58 });

    expect(filter.targets).toEqual([{ datasetId: A, columnName: "county" }]);
    expect(
      DataPageFilters.addDataset({
        filter,
        datasetId: B,
        columnNames: ["beds", "County"],
      }).targets,
    ).toEqual([
      { datasetId: A, columnName: "county" },
      { datasetId: B, columnName: "County" },
    ]);
  });

  it("adds data by its field name, also after the filter is renamed", () => {
    const filter = {
      ...make({ dataType: "varchar" }),
      label: "Area",
    };
    const added = DataPageFilters.addDataset({
      filter,
      datasetId: B,
      columnNames: ["Area", "County"],
    });

    expect(added.targets.slice(1)).toEqual([
      { datasetId: B, columnName: "County" },
    ]);
    expect(
      DataPageFilters.addDataset({
        filter: added,
        datasetId: B,
        columnNames: ["Area", "County"],
      }).targets,
    ).toEqual(added.targets);
  });

  it("finds the filter already on a field, whichever of its data", () => {
    const filter = DataPageFilters.addDataset({
      filter: make({ dataType: "varchar" }),
      datasetId: B,
      columnNames: ["County"],
    });
    const find = (datasetId: string) => {
      return DataPageFilters.findByTarget({
        filters: [filter],
        target: { datasetId, columnName: "County" },
      });
    };

    expect(find(B)).toBe(filter);
    // The first dataset's field is "county".
    expect(find(A)).toBeUndefined();
  });

  it("offers dates for a date field, text for a field with many values", () => {
    expect(make({ dataType: "date" }).mode).toBe("date_range");
    expect(make({ dataType: "timestamp" }).mode).toBe("date_range");
    expect(make({ dataType: "varchar", distinctCount: 58 }).mode).toBe(
      "select_multi",
    );
    expect(make({ dataType: "varchar", distinctCount: 500 }).mode).toBe(
      "select_multi",
    );
    expect(make({ dataType: "varchar", distinctCount: 501 }).mode).toBe(
      "contains",
    );
    expect(make({ dataType: "bigint", distinctCount: 501 }).mode).toBe(
      "select_multi",
    );
  });

  it("keeps the first value when several become one", () => {
    expect(
      DataPageFilters.withMode(multi(["Kern", "Alpine"]), "select_single"),
    ).toEqual({
      id: "f",
      label: "County",
      targets: [{ datasetId: A, columnName: "county" }],
      keepOutOfLinks: true,
      mode: "select_single",
      options: ["Kern", "Alpine"],
      defaults: ["Kern"],
    });
  });

  it("keeps the options and first choice when one value becomes several", () => {
    expect(
      DataPageFilters.withMode(
        { ...multi(["Kern"]), mode: "select_single" },
        "select_multi",
      ),
    ).toEqual(multi(["Kern"]));
  });

  it("starts with nothing chosen when values become text", () => {
    expect(DataPageFilters.withMode(multi(["Kern"]), "contains")).toEqual({
      id: "f",
      label: "County",
      targets: [{ datasetId: A, columnName: "county" }],
      keepOutOfLinks: true,
      mode: "contains",
      default: "",
    });
  });

  it("keeps the first value that is not blank when one is kept", () => {
    expect(
      DataPageFilters.withMode(
        multi(["", "  ", "Alpine", "Kern"]),
        "select_single",
      ),
    ).toMatchObject({ defaults: ["Alpine"] });
  });

  it("drops the chosen values and options when values become dates", () => {
    expect(
      DataPageFilters.withMode(multi(["Kern"]), "date_range"),
    ).toStrictEqual({
      id: "f",
      label: "County",
      targets: [{ datasetId: A, columnName: "county" }],
      keepOutOfLinks: true,
      mode: "date_range",
    });
  });

  it.each([
    { mode: "contains" as const, default: "fever" },
    { mode: "date_range" as const, start: "2020-05-01", end: "2020-12-31" },
  ])(
    "starts a list of values with only its own settings (from $mode)",
    (settings) => {
      const filter = { id: "f", label: "County", targets: [], ...settings };

      expect(DataPageFilters.withMode(filter, "select_multi")).toStrictEqual({
        id: "f",
        label: "County",
        targets: [],
        mode: "select_multi",
        options: [],
        defaults: [],
      });
    },
  );

  it("leaves a filter alone when its kind does not change", () => {
    const filter = multi(["Kern"]);

    expect(DataPageFilters.withMode(filter, "select_multi")).toEqual(filter);
  });
});
