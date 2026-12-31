import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { prop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import {
  AvaDexieVersionManager,
  CURRENT_AVA_DEXIE_VERSION,
} from "./dexieVersions";

const db = AvaDexieVersionManager.getVersion(CURRENT_AVA_DEXIE_VERSION);

describe("AvaDexie tables", () => {
  it("has a documented home for every table", () => {
    const document = readFileSync(
      join(process.cwd(), "docs/architecture/desktop-local-records.md"),
      "utf8",
    );
    const undocumentedTables = db.tables.map(prop("name")).filter((name) => {
      return !document.includes(`\`${name}\``);
    });

    expect(undocumentedTables).toEqual([]);
  });
});
