import { camelCaseKeysIfReversible } from "@utils/objects/camelCaseKeysIfReversible/camelCaseKeysIfReversible.ts";
import { snakeCaseKeysIfReversible } from "@utils/objects/snakeCaseKeysIfReversible/snakeCaseKeysIfReversible.ts";
import { describe, expect, it } from "vitest";

describe("snakeCaseKeysIfReversible", () => {
  it("renames names that come back unchanged, at every depth", () => {
    expect(
      snakeCaseKeysIfReversible({
        xAxisKey: [{ rawSql: "select 1" }, null, "asIs"],
        organization1Name: { isOpen: true },
      }),
    ).toEqual({
      x_axis_key: [{ raw_sql: "select 1" }, null, "asIs"],
      organization1_name: { is_open: true },
    });
  });

  it.each([
    "Region 1",
    "Region",
    "2nd dose",
    "dose_1a",
    "card-1:content",
    "__type",
    "rawSQL",
    "Größe",
    "",
    "__proto__",
  ])("keeps the name %j, which would not come back", (name) => {
    const edited = { nested: [{ [name]: { [name]: 1 } }] };

    const stored = snakeCaseKeysIfReversible(edited);

    expect(Object.keys(stored.nested[0]!)).toEqual([name]);
    expect(stored).toEqual(edited);
    expect(camelCaseKeysIfReversible(stored)).toEqual(edited);
  });

  it("keeps two names that would become the same one", () => {
    const edited = { region_name: 1, regionName: 2 };

    const stored = snakeCaseKeysIfReversible(edited);

    expect(stored).toEqual(edited);
    expect(camelCaseKeysIfReversible(stored)).toEqual(edited);
  });
});
