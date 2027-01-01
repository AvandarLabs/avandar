import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { generateTables } from "@avandar/sync";
import {
  discoverStandardClients,
  standardSchema,
} from "@sync/src/__tests__/standardCases.fixtures";
import { afterEach, expect, it, vi } from "vitest";
import { loadMigrationsFromDir } from "../../../main/services/loadMigrations/loadMigrations";
import { SYNCABLE_TABLES } from "../../../sync/syncable-tables";
import {
  BASELINE_PATH,
  makeBaselineFromSchemas,
} from "../makeBaselineFromSchemas";
import type { Catalog } from "@avandar/sync";

vi.mock("$/db/supabase/AvaSupabase.ts", () => {
  return {
    AvaSupabase: {
      db: () => {
        throw new Error("No session during discovery");
      },
    },
  };
});
const migrations = fileURLToPath(
  new URL("../../../migrations/", import.meta.url),
);
const catalog: Catalog = JSON.parse(
  readFileSync(
    new URL("../../../../../shared/sync/catalog.gen.json", import.meta.url),
    "utf8",
  ),
);
const indexName = "idx_crosswalks__datasets__layout_id_dataset_id";
const folders: string[] = [];
afterEach(() => {
  folders.splice(0).forEach((dir) => {
    rmSync(dir, { recursive: true, force: true });
  });
});

function _directory(baseline: string): string {
  const dir = mkdtempSync(join(tmpdir(), "sync-baseline-"));
  folders.push(dir);
  readdirSync(migrations)
    .filter((name) => {
      return name.endsWith(".gen.sql");
    })
    .forEach((name) => {
      writeFileSync(
        join(dir, name),
        name.startsWith("000000")
          ? baseline
          : readFileSync(join(migrations, name)),
      );
    });
  return dir;
}
function _tables(db: DatabaseSync): string[] {
  return db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .all()
    .map((row) => {
      return String(row.name);
    });
}
function _index(db: DatabaseSync): string[] {
  return db
    .prepare(`PRAGMA index_info('${indexName}')`)
    .all()
    .map((row) => {
      return String(row.name);
    });
}
function _load({ dir, db }: { dir: string; db: DatabaseSync }): void {
  loadMigrationsFromDir(dir).forEach(({ sql }) => {
    db.exec(sql);
  });
}

it("loads the baseline and every migration in order with one composite membership index", () => {
  const db = new DatabaseSync(":memory:");
  try {
    const dir = _directory(makeBaselineFromSchemas());
    const loadedNames = loadMigrationsFromDir(dir).map(({ name }) => {
      return name;
    });
    const expectedNames = readdirSync(dir)
      .filter((name) => {
        return name.endsWith(".gen.sql");
      })
      .sort();
    expect(loadedNames[0]).toBe("00000000000000_baseline.gen.sql");
    expect(loadedNames).toEqual(expectedNames);
    expect(loadedNames).toContain(
      "20261221232650_crosswalk_layout_visibility.gen.sql",
    );
    expect(loadedNames).toContain(
      "20261229052338_crosswalk_review_fixes.gen.sql",
    );
    expect(() => {
      _load({ dir, db });
    }).not.toThrow();
    expect(_tables(db)).toEqual([...SYNCABLE_TABLES].sort());
    expect(_index(db)).toEqual(["layout_id", "dataset_id"]);
    expect(
      db
        .prepare(
          "SELECT count(*) AS n FROM sqlite_master WHERE type = 'index' AND name = ?",
        )
        .get(indexName)?.n,
    ).toBe(1);
    db.exec(
      "INSERT INTO crosswalks__datasets (id, workspace_id, crosswalk_id, layout_id, dataset_id) VALUES ('membership', 'workspace', 'crosswalk', 'layout', 'dataset')",
    );
    expect(
      db.prepare("SELECT count(*) AS n FROM crosswalks__datasets").get()?.n,
    ).toBe(1);
  } finally {
    db.close();
  }
});

it("the committed baseline is byte-identical to the current generated SQL", () => {
  expect(readFileSync(BASELINE_PATH, "utf8")).toBe(makeBaselineFromSchemas());
});

it("creates exactly the real catalog tables in a separate fresh database", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(generateTables(catalog));
    expect(_tables(db)).toEqual(
      catalog.tables
        .map(({ name }) => {
          return name;
        })
        .sort(),
    );
  } finally {
    db.close();
  }
});

function _schemas(): string[] {
  const dir = fileURLToPath(
    new URL("../../../../../supabase/schemas/", import.meta.url),
  );
  return readdirSync(dir)
    .filter((name) => {
      return name.endsWith(".sql");
    })
    .sort()
    .map((name) => {
      return readFileSync(join(dir, name), "utf8");
    });
}

it("an added table and its client leave the frozen list and baseline unchanged", () => {
  vi.stubEnv("MODE", "sync-collect");
  try {
    const original = makeBaselineFromSchemas(_schemas());
    const beforeList = [...SYNCABLE_TABLES];
    const added = [..._schemas(), ...standardSchema];
    const parentOnly = discoverStandardClients(false);
    const withChild = discoverStandardClients();
    expect(
      parentOnly.tables.map(({ name }) => {
        return name;
      }),
    ).toEqual(["chart_folders", "sync_replaced_versions"]);
    expect(
      withChild.tables.map(({ name }) => {
        return name;
      }),
    ).toEqual(["chart_folders", "chart_labels", "sync_replaced_versions"]);
    expect(makeBaselineFromSchemas(added)).toBe(original);
    expect(SYNCABLE_TABLES).toEqual(beforeList);
  } finally {
    vi.unstubAllEnvs();
  }
});

it("upgrades a source-generated older baseline to the composite membership index", () => {
  const older = _schemas().map((sql) => {
    return sql
      .replace(
        /idx_crosswalks__datasets__layout_id_dataset_id/g,
        "idx_crosswalks__datasets__layout_id",
      )
      .replace(/\(layout_id, dataset_id\)/g, "(layout_id)");
  });
  const db = new DatabaseSync(":memory:");
  try {
    _load({ dir: _directory(makeBaselineFromSchemas(older)), db });
    expect(_index(db)).toEqual(["layout_id", "dataset_id"]);
    expect(
      db
        .prepare("PRAGMA index_list('crosswalks__datasets')")
        .all()
        .filter((row) => {
          return row.name === "idx_crosswalks__datasets__layout_id";
        }),
    ).toHaveLength(0);
  } finally {
    db.close();
  }
});

it("does not suppress unrelated migration errors", () => {
  const dir = _directory(makeBaselineFromSchemas());
  writeFileSync(
    join(dir, "20270101000000_invalid.gen.sql"),
    "CREATE INDEX broken ON missing_table (id);",
  );
  const db = new DatabaseSync(":memory:");
  try {
    expect(() => {
      _load({ dir, db });
    }).toThrow(/no such table.*missing_table/);
  } finally {
    db.close();
  }
});
