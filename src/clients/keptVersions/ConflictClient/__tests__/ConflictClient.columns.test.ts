import {
  makeObjectFromEntries,
  objectValuesMap,
  prop,
  sortStrings,
} from "@avandar/utils";
import { describe, expect, it } from "vitest";
import catalogJson from "$/sync/catalog.gen.json";
import {
  ACCESS_COLUMNS,
  COPYABLE_TABLES,
  PUBLICATION_COLUMNS,
} from "@/clients/keptVersions/ConflictClient/ConflictClient.constants";
import type { Catalog } from "@avandar/sync";

const CATALOG = catalogJson as Catalog;
const WRITABLE_TABLES = CATALOG.tables.filter(prop("writable"));

/** The columns with such a name that the catalog has, as a list per table. */
function _findColumns(
  isMatch: (column: string, table: string) => boolean,
): Partial<Record<string, string[]>> {
  return makeObjectFromEntries(
    WRITABLE_TABLES.map((table) => {
      const names = table.columns.map(prop("name")).filter((name) => {
        return isMatch(name, table.name);
      });
      return [table.name, sortStrings(names)] as const;
    }).filter(([, names]) => {
      return names.length > 0;
    }),
  );
}

function _sortLists(
  lists: Readonly<Partial<Record<string, readonly string[]>>>,
): Partial<Record<string, string[]>> {
  return objectValuesMap(lists, (names) => {
    return sortStrings(names ?? []);
  });
}

describe("the lists of columns", () => {
  it("name every column that publishes a record or holds its link", () => {
    expect(_sortLists(PUBLICATION_COLUMNS)).toEqual(
      _findColumns((column) => {
        return (
          ["is_public", "slug", "visibility"].includes(column) ||
          column.startsWith("snapshot_")
        );
      }),
    );
  });

  it("name every column that says who owns, wrote or may open a record", () => {
    expect(_sortLists(ACCESS_COLUMNS)).toEqual(
      _findColumns((column) => {
        return [
          "owner_id",
          "owner_profile_id",
          "is_restricted",
          "author_user_id",
          "user_id",
        ].includes(column);
      }),
    );
  });

  it("allow a copy of dashboards and maps only", () => {
    expect(sortStrings([...COPYABLE_TABLES])).toEqual(["dashboards", "maps"]);
  });
});
