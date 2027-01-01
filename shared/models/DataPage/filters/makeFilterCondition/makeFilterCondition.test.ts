import { describe, expect, it } from "vitest";
import { makeFilterCondition } from "$/models/DataPage/filters/makeFilterCondition/makeFilterCondition.ts";

describe("makeFilterCondition", () => {
  it.each([
    ["a list of no values", { in: [] }, "FALSE"],
    ["a range with no ends", {}, "TRUE"],
    ["a range with no real dates", { from: "2020-02-30", to: "soon" }, "TRUE"],
  ])("keeps the expected rows for %s", (_, test, condition) => {
    expect(makeFilterCondition({ columnName: "county", test })).toBe(condition);
  });

  it("quotes the field and searches the text as written", () => {
    expect(
      makeFilterCondition({
        columnName: 'my "county"',
        test: { contains: " 100%_ " },
      }),
    ).toBe(`CAST("my ""county""" AS VARCHAR) ILIKE '%100\\%\\_%' ESCAPE '\\'`);
  });
});
