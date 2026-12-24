import { describe, expect, it } from "vitest";
import { buildAddressKeySql } from "@/clients/qetl/QueryMediator/datasetLocations/buildAddressKeySql/buildAddressKeySql";
import { buildAddressTextSql } from "@/clients/qetl/QueryMediator/datasetLocations/buildAddressTextSql/buildAddressTextSql";

describe("buildAddressKeySql", () => {
  it("lowercases the address text, so a key ignores letter case", () => {
    const columnSqls = ['"street"', '"city"'];
    expect(buildAddressKeySql(columnSqls)).toBe(
      `lower(${buildAddressTextSql(columnSqls)})`,
    );
  });

  it("refuses more than six columns, like the address text", () => {
    const sevenColumnSqls = Array.from({ length: 7 }, (_element, index) => {
      return `"column_${index}"`;
    });
    expect(() => {
      return buildAddressKeySql(sevenColumnSqls);
    }).toThrow("Expected 1 to 6 address columns, got 7");
  });
});
