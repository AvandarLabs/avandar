import { camelCaseKeysIfReversible } from "@utils/objects/camelCaseKeysIfReversible/camelCaseKeysIfReversible.ts";
import { snakeCaseKeysIfReversible } from "@utils/objects/snakeCaseKeysIfReversible/snakeCaseKeysIfReversible.ts";
import { describe, expect, it } from "vitest";
import type { Expect, IsEqual } from "@utils/types/testUtilities.types.ts";

describe("camelCaseKeysIfReversible", () => {
  it("renames names that come back unchanged, at every depth", () => {
    expect(
      camelCaseKeysIfReversible({
        x_axis_key: [{ raw_sql: "select 1" }, null, "as_is"],
        organization1_name: { is_open: true },
      }),
    ).toEqual({
      xAxisKey: [{ rawSql: "select 1" }, null, "as_is"],
      organization1Name: { isOpen: true },
    });
  });

  it.each([
    "Region 1",
    "Region",
    "2nd dose",
    "region_1",
    "dose_1a",
    "card-1:content",
    "__type",
    "rawSQL",
    "Größe",
    "",
    "__proto__",
  ])("keeps the name %j, which would not come back", (name) => {
    const stored = { nested: [{ [name]: { [name]: 1 } }] };

    const read = camelCaseKeysIfReversible(stored);

    expect(JSON.stringify(read)).toBe(JSON.stringify(stored));
    expect(snakeCaseKeysIfReversible(read)).toEqual(stored);
  });

  it("keeps two names that would become the same one", () => {
    const stored = { region_name: 1, regionName: 2 };

    const read = camelCaseKeysIfReversible(stored);

    expect(read).toEqual(stored);
    expect(snakeCaseKeysIfReversible(read)).toEqual(stored);
  });

  it.each([null, undefined, 1, "some_text", true])(
    "returns %j as it is",
    (value) => {
      expect(camelCaseKeysIfReversible(value)).toBe(value);
    },
  );
});

const renamedObject = camelCaseKeysIfReversible({
  raw_sql: "select 1",
  row_counts: [1],
});

// @ts-expect-error allow unused variable declaration.
type TypeTests = [
  // The names are unknown until the app runs, so no old name can be read.
  Expect<IsEqual<typeof renamedObject, { [key: string]: string | number[] }>>,
];
