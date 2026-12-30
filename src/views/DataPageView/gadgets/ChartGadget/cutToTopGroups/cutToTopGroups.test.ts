import { describe, expect, it } from "vitest";
import { cutToTopGroups } from "./cutToTopGroups";

describe("cutToTopGroups", () => {
  it("keeps every color of the groups it shows", () => {
    const rows = [
      { county: "Kern", sex: "F" },
      { county: "Kern", sex: "M" },
      { county: "Alpine", sex: "F" },
      { county: "Yolo", sex: "F" },
    ];
    expect(cutToTopGroups({ rows, groupColumn: "county", count: 2 })).toEqual({
      rows: rows.slice(0, 3),
      shown: 2,
      total: 3,
    });
    expect(
      cutToTopGroups({ rows, groupColumn: "county", count: undefined }),
    ).toEqual({ rows, shown: 3, total: 3 });
  });
  it("does not cut ungrouped rows", () => {
    const rows = [{ value: 1 }, { value: 2 }];
    expect(cutToTopGroups({ rows, groupColumn: undefined, count: 1 })).toEqual({
      rows,
      shown: 0,
      total: 0,
    });
  });
});
