import { describe, expect, it } from "vitest";
import { makeXlsxColumnNamesFromHeaders } from "./makeXlsxColumnNamesFromHeaders";

describe("makeXlsxColumnNamesFromHeaders", () => {
  it.each([
    [
      ["a", "", "b"],
      ["a", "column_2", "b"],
    ],
    [
      ["name", "Name", "NAME"],
      ["name", "Name_2", "NAME_3"],
    ],
    [
      ["a", "a", "a_2"],
      ["a", "a_3", "a_2"],
    ],
    [
      ["", "column_1"],
      ["column_1_2", "column_1"],
    ],
  ])("names %j as %j", (headers, names) => {
    expect(makeXlsxColumnNamesFromHeaders({ headers })).toEqual(names);
  });

  it.each([
    ["the current names", ["city", "column_2"], ["city", "column_2"]],
    [
      "the current names in another order",
      ["column_2", "city"],
      ["city", "column_2"],
    ],
    ["the legacy __EMPTY names", ["__EMPTY", "city"], ["city", "__EMPTY"]],
  ])("matches %s", (_, expectedOriginalNames, names) => {
    expect(
      makeXlsxColumnNamesFromHeaders({
        headers: ["city", ""],
        expectedOriginalNames,
      }),
    ).toEqual(names);
  });

  it("numbers repeats using the legacy __EMPTY and _1 convention", () => {
    const expectedOriginalNames = ["a", "a_1", "a_2", "__EMPTY", "__EMPTY_1"];
    expect(
      makeXlsxColumnNamesFromHeaders({
        headers: ["a", "a", "a", "", ""],
        expectedOriginalNames,
      }),
    ).toEqual(expectedOriginalNames);
  });

  it.each([
    ["a renamed column", ["town"]],
    ["a missing column", ["city", "cases"]],
    ["no columns", []],
  ])("refuses a dataset with %s", (_, expectedOriginalNames) => {
    expect(() => {
      return makeXlsxColumnNamesFromHeaders({
        headers: ["city"],
        expectedOriginalNames,
      });
    }).toThrow(expect.objectContaining({ code: "columns-changed" }));
  });
});
