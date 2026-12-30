import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import {
  discoverClients,
  findClientModules,
  generateCatalog,
} from "$/sync/collect.ts";

it(
  "every discovered factory contributes a table in exactly one workspace or account scope",
  { timeout: 60_000 },
  async () => {
    const catalog = await discoverClients();
    expect(
      findClientModules().reduce((count, module) => {
        return count + module.factories;
      }, 0),
    ).toBe(catalog.tables.length);
    const workspace = catalog.tables.flatMap(({ name, scope }) => {
      return "column" in scope && scope.column === "workspace_id" ? [name] : [];
    });
    const account = catalog.tables.flatMap(({ name, scope }) => {
      return "account" in scope && scope.account ? [name] : [];
    });
    expect([...workspace, ...account].sort()).toEqual(
      catalog.tables
        .map(({ name }) => {
          return name;
        })
        .sort(),
    );
    expect(account).toEqual([
      "data_catalog_drives",
      "data_catalog_listings",
      "data_catalog_listings__relation_columns",
      "workspaces",
    ]);
    expect(
      catalog.tables
        .filter((table) => {
          return table.name.startsWith("crosswalks");
        })
        .map((table) => {
          return table.name;
        }),
    ).toEqual([
      "crosswalks",
      "crosswalks__columns",
      "crosswalks__datasets",
      "crosswalks__layouts",
      "crosswalks__mappings",
    ]);
    expect(
      catalog.tables.find((table) => {
        return table.name === "crosswalks";
      })?.standard,
    ).toBe(false);
    expect(
      catalog.tables
        .find((table) => {
          return table.name === "comments";
        })
        ?.columns.find((column) => {
          return column.name === "created_at";
        }),
    ).toMatchObject({
      defaultValue: { kind: "submitted_at" },
      writePolicy: "insert_optional",
    });
    expect(
      catalog.tables
        .find((table) => {
          return table.name === "datasets__csv_file";
        })
        ?.columns.find((column) => {
          return column.name === "newline_delimiter";
        }),
    ).toMatchObject({
      defaultSql: "E'\\n'",
      defaultValue: { kind: "literal", value: "\n" },
    });
    expect(
      catalog.tables
        .find((table) => {
          return table.name === "dashboards";
        })
        ?.columns.find((column) => {
          return column.name === "is_public";
        })?.writePolicy,
    ).toBe("read_only");
    expect(
      catalog.tables.find((table) => {
        return table.name === "data_catalog_drives";
      }),
    ).toMatchObject({ writable: false, deletable: false });
    const generated = readFileSync(
      fileURLToPath(
        new URL("../../../../../shared/sync/catalog.gen.json", import.meta.url),
      ),
      "utf8",
    );
    expect(`${JSON.stringify(catalog, null, 2)}\n`).toBe(generated);
  },
);

it(
  "reordered client modules generate identical bytes and stale output fails",
  { timeout: 60_000 },
  async () => {
    const directory = mkdtempSync(join(tmpdir(), "avandar-catalog-test-"));
    const output = join(directory, "catalog.json");
    try {
      await generateCatalog({
        output,
        modules: findClientModules().toReversed(),
      });
      const generated = readFileSync(
        fileURLToPath(
          new URL(
            "../../../../../shared/sync/catalog.gen.json",
            import.meta.url,
          ),
        ),
        "utf8",
      );
      expect(readFileSync(output, "utf8")).toBe(generated);
      writeFileSync(output, "stale\n");
      await expect(generateCatalog({ output, check: true })).rejects.toThrow(
        /Stale sync catalog.*sync:generate/,
      );
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  },
);
