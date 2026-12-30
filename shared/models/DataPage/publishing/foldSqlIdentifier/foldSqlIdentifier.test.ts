import { describe, expect, it } from "vitest";
import { foldSqlIdentifier } from "$/models/DataPage/publishing/foldSqlIdentifier/foldSqlIdentifier.ts";

describe("foldSqlIdentifier", () => {
  it("folds ASCII uppercase letters to lowercase", () => {
    expect(foldSqlIdentifier("County_Name_2025")).toBe("county_name_2025");
  });

  it("keeps non-ASCII uppercase and lowercase letters distinct", () => {
    expect(foldSqlIdentifier("État")).toBe("État");
    expect(foldSqlIdentifier("état")).toBe("état");
    expect(foldSqlIdentifier("État")).not.toBe(foldSqlIdentifier("état"));
  });
});
