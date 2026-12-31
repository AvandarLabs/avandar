import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { objectKeys, prop, propEq, propIsDefined } from "@avandar/utils";
import { discoverStandardClients } from "@sync/src/__tests__/standardCases.fixtures.ts";
import { StandardCasesHost } from "@sync/src/__tests__/StandardCasesHost.ts";
import {
  TEST_WORKSPACE_ID,
  TEST_COMMENT_ID,
} from "@sync/src/bindCrud/__tests__/BindCrudWireFixture.ts";
import { generateTables } from "@sync/src/generateTables.ts";
import { standardCases } from "@sync/src/standardCases.ts";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type {
  Catalog,
  CatalogTable,
} from "@sync/src/register/register.types.ts";
import type { ClientCaseName } from "@sync/src/standardCases.ts";

vi.mock("$/db/supabase/AvaSupabase.ts", () => {
  return {
    AvaSupabase: {
      db: () => {
        throw new Error("Discovery must not open a session");
      },
    },
  };
});
let forward: Catalog;
beforeAll(() => {
  vi.stubEnv("MODE", "sync-collect");
  forward = discoverStandardClients();
  StandardCasesHost.build();
}, 300_000);
afterAll(() => {
  vi.unstubAllEnvs();
});

it("generates identical DDL when catalog tables and columns are reordered", () => {
  const reversed = {
    ...forward,
    tables: [...forward.tables].reverse().map((table) => {
      return { ...table, columns: [...table.columns].reverse() };
    }),
  };
  expect(generateTables(reversed)).toEqual(generateTables(forward));
});

it.each([45, 46, 63])(
  "preserves full workspace index names for %i-character table identifiers",
  (length) => {
    const tables = ["a", "b"].map((suffix) => {
      return {
        ...forward.tables[0]!,
        name: `${"t".repeat(length - 1)}${suffix}`,
      };
    });
    const catalog = { ...forward, tables };
    expect(() => {
      return generateTables(catalog);
    }).not.toThrow();
    const db = new DatabaseSync(":memory:");
    try {
      db.exec(generateTables(catalog));
      const expected = tables.map(({ name }) => {
        return `idx_${name}__workspace_id`;
      });
      expect(
        db
          .prepare(
            "SELECT name FROM sqlite_schema WHERE type = 'index' AND name LIKE 'idx_%' ORDER BY name",
          )
          .all()
          .map(({ name }) => {
            return name;
          }),
      ).toEqual(expected);
      expected.forEach((name) => {
        expect(
          db
            .prepare("SELECT name FROM pragma_index_info(?) ORDER BY seqno")
            .all(name)
            .map((column) => {
              return column.name;
            }),
        ).toEqual(["workspace_id"]);
      });
    } finally {
      db.close();
    }
  },
);

const invalidIdentifiers = [
  "",
  "Uppercase",
  "has-dash",
  "t".repeat(64),
  "sqlite_reserved",
  'has"quote',
];
it.each(invalidIdentifiers)(
  "rejects invalid source table identifier %j",
  (name) => {
    const catalog = { ...forward, tables: [{ ...forward.tables[0]!, name }] };
    expect(() => {
      return generateTables(catalog);
    }).toThrow(/Invalid local catalog identifier/);
  },
);
it.each(invalidIdentifiers)(
  "rejects invalid source column identifier %j",
  (name) => {
    const table = forward.tables[0]!;
    const columns = [...table.columns, { ...table.columns[0]!, name }];
    const catalog = { ...forward, tables: [{ ...table, columns }] };
    expect(() => {
      return generateTables(catalog);
    }).toThrow(/Invalid local catalog identifier/);
  },
);

async function _roundTrip(
  label: CatalogTable,
): Promise<{ text: unknown; copies: number }> {
  const host = await StandardCasesHost.open(forward);
  try {
    const cases = standardCases(forward).filter((test) => {
      return test.table === label.name && test.name === "restart";
    });
    await Promise.all(
      cases.map((test) => {
        return test.run?.(host.adapter);
      }),
    );
    expect((await host.snapshot()).error).toBeNull();
    const rows = await host
      .client(label.name)
      .getPage({ pageSize: 10, pageNum: 0 });
    return { text: rows[0]?.text, copies: rows.length };
  } finally {
    await host.close();
  }
}

it("one edited row remains after replay", async () => {
  const label = forward.tables.find(propEq("name", "chart_labels"))!;
  expect(await _roundTrip(label)).toMatchObject({ text: "South", copies: 1 });
});

const runnable = {
  create: "keeps the inserted row and sends its change",
  edit: "keeps the edited row and sends its update",
  restart: "restores the edited row and queue after restart",
  repeat: "retries identical bytes and retains one edited row",
  refuse: "shows and sends the later edit of a refused row before other work",
} satisfies Partial<Record<ClientCaseName, string>>;
["chart_folders", "chart_labels"].forEach((table) => {
  objectKeys(runnable).forEach((name) => {
    it(`${table}: ${runnable[name]}`, async () => {
      const test = standardCases(forward).find((entry) => {
        return entry.table === table && entry.name === name;
      });
      expect(test, `${table}.${name} must be generated`).toBeDefined();
      const host = await StandardCasesHost.open(forward);
      try {
        const runCase = vi.fn(host.adapter.runCase);
        await test!.run!({ runCase });
        expect(runCase).toHaveBeenCalledExactlyOnceWith({
          table: expect.objectContaining({ name: table }),
          name,
        });
      } finally {
        await host.close();
      }
    });
  });
});

it("a client-only addition is discovered and runs its generated create case", async () => {
  const before = discoverStandardClients(false);
  const after = discoverStandardClients();
  expect(before.tables.map(prop("name"))).toEqual(["chart_folders"]);
  const added = standardCases(after).find((test) => {
    return test.table === "chart_labels" && test.name === "create";
  });
  expect(added).toMatchObject({ table: "chart_labels", name: "create" });
  const host = await StandardCasesHost.open(after);
  try {
    await added!.run!(host.adapter);
    expect(await host.client("chart_labels").getCount({})).toBe(1);
  } finally {
    await host.close();
  }
});

it("write facts omit forbidden cases and pending cases have no runnable function", () => {
  const cases = standardCases(forward);
  const pending = cases.filter(propIsDefined("pending"));
  expect([...new Set(pending.map(prop("name")))]).toEqual([
    "delete",
    "conflict",
    "lostAccess",
  ]);
  pending.forEach((test) => {
    expect(test.pending).toMatch(/not available/);
    expect(test).not.toHaveProperty("run");
  });
  expect(
    cases.filter(propEq("table", "chart_labels")).map(prop("name")),
  ).toEqual([
    "create",
    "edit",
    "delete",
    "restart",
    "repeat",
    "refuse",
    "conflict",
    "lostAccess",
  ]);
  const readOnly = structuredClone(forward);
  readOnly.tables.forEach((table) => {
    table.writable = false;
    table.deletable = false;
    table.columns.forEach((column) => {
      column.writePolicy = "read_only";
    });
  });
  expect(
    standardCases(readOnly)
      .filter(propEq("table", "chart_labels"))
      .map(prop("name")),
  ).toEqual(["restart", "lostAccess"]);
  const insertOnly = structuredClone(forward);
  insertOnly.tables.forEach((table) => {
    table.columns.forEach((column) => {
      column.writePolicy = column.writePolicy.includes("required")
        ? "insert_required"
        : "insert_optional";
    });
  });
  expect(
    standardCases(insertOnly).some(({ name }) => {
      return name === "edit" || name === "conflict";
    }),
  ).toBe(false);
});

it.todo("delete: local delete operations are not available");
it.todo("conflict: retaining both changed versions is not available");
it.todo("lostAccess: verified access-loss purging is not available");

it("production adapters are explicitly unavailable instead of passing unimplemented cases", async () => {
  const catalog: Catalog = JSON.parse(
    readFileSync(
      new URL("../../../../../shared/sync/catalog.gen.json", import.meta.url),
      "utf8",
    ),
  );
  const unavailable = catalog.tables.filter(prop("standard"));
  const cases = standardCases(catalog).filter(prop("run"));
  const caseTables = new Set(cases.map(prop("table")));
  expect(caseTables.size).toBeGreaterThan(0);
  expect(caseTables).toEqual(new Set(unavailable.map(prop("name"))));
  await Promise.all(
    cases.map(async (test) => {
      await expect(test.run!()).rejects.toThrow(
        `Adapter unavailable for ${test.table}`,
      );
    }),
  );
  console.info(
    `Production adapter suites: 0 run; ${unavailable.length} unavailable (${unavailable
      .map(prop("name"))
      .join(", ")}).`,
  );
});

it("the core rejects a delete change until deletion is available", async () => {
  const host = await StandardCasesHost.open(forward);
  try {
    await expect(
      host.command({
        kind: "request",
        request: {
          operationId: crypto.randomUUID(),
          workspaceId: TEST_WORKSPACE_ID,
          changes: [
            {
              table: "chart_labels",
              key: TEST_COMMENT_ID,
              kind: "delete",
              data: {},
            },
          ],
        },
      }),
    ).rejects.toThrow(/unknown variant `delete`/);
  } finally {
    await host.close();
  }
});

it("laterServerValue: a complete pull replaces an accepted edit with the server value", async () => {
  const host = await StandardCasesHost.open(forward);
  try {
    const row = await host.seed(
      forward.tables.find(propEq("name", "chart_labels"))!,
    );
    const api = host.client("chart_labels");
    await api.update({ id: String(row.id), data: { text: "South" } });
    await host.accept();
    await host.accept();
    expect(
      (await host.snapshot({ chart_labels: [{ ...row, text: "East" }] })).error,
    ).toBeNull();
    expect(await api.getById({ id: String(row.id) })).toMatchObject({
      text: "East",
    });
  } finally {
    await host.close();
  }
});

it("rowMissingFromPull: the missing row is hidden while its waiting edit stays stored", async () => {
  const host = await StandardCasesHost.open(forward);
  try {
    const row = await host.seed(
      forward.tables.find(propEq("name", "chart_labels"))!,
    );
    await host.accept();
    const api = host.client("chart_labels");
    await api.update({ id: String(row.id), data: { text: "South" } });
    const before = (await host.operations())[1]!;
    expect((await host.snapshot()).error).toBeNull();
    expect(await api.getById({ id: String(row.id) })).toBeUndefined();
    expect(await host.operations()).toEqual([before]);
  } finally {
    await host.close();
  }
});
