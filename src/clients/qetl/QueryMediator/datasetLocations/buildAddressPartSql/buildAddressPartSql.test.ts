import { describe, expect, it } from "vitest";
import { buildAddressPartSql } from "@/clients/qetl/QueryMediator/datasetLocations/buildAddressPartSql/buildAddressPartSql";

describe("buildAddressPartSql", () => {
  it("builds the exact expression that stored address keys depend on", () => {
    expect(buildAddressPartSql('"street"')).toBe(
      String.raw`coalesce(trim(regexp_replace(CAST("street" AS VARCHAR), '\s+', ' ', 'g')), '')`,
    );
  });

  it("uses the column SQL exactly as given, without quoting it again", () => {
    expect(buildAddressPartSql('"Street ""A"""')).toContain(
      'CAST("Street ""A""" AS VARCHAR)',
    );
  });
});
