/** Application inventory keeps hosted, catalog and protected-table evidence. */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { CoverageFixtures } from "$/sync/__tests__/CoverageFixtures.ts";
import { AccessTables } from "$/sync/accessTables.ts";
import { checkCoverage, inventory } from "$/sync/checkCoverage.ts";
import {
  discoverClients,
  findClientModules,
  generateCatalog,
} from "$/sync/collect.ts";
import type { CallSite } from "$/sync/checkCoverage.ts";

const ROOT = CoverageFixtures.ROOT;
const _fixture = CoverageFixtures.create;
const FACTORY = "$/RdbCrudClient/createRdbCrudClient";
const NAMED = `import {createRdbCrudClient as make} from "${FACTORY}";`;

describe("factory discovery", () => {
  afterEach(CoverageFixtures.removeAll);

  it.each([
    `import * as Crud from "${FACTORY}"; Crud.createRdbCrudClient({tableName:"notes"});`,
    `${NAMED} const detached = make; detached({tableName:"notes"});`,
    `${NAMED} export const label = "notes";`,
    `import {createRdbCrudClient as make, createRdbCrudClient as other} from "${FACTORY}"; make({tableName:"notes"});`,
  ])(
    "reports the source and supported form for unsupported factory imports in %s",
    (source) => {
      const root = _fixture({
        "src/Client.ts": `\n${source}`,
        "shared/Empty.ts": "",
      });
      expect(() => {
        findClientModules(root);
      }).toThrow(/Client\.ts.*createRdbCrudClient/);
    },
  );

  it("rejects a deferred factory during catalog registration", async () => {
    const factory = join(ROOT, "shared/RdbCrudClient/createRdbCrudClient.ts");
    const root = _fixture({
      "src/Client.ts": `import {createRdbCrudClient as make} from ${JSON.stringify(factory)};
        export const lazy = () => make({tableName:"notes"});`,
      "shared/Empty.ts": "",
    });
    const modules = findClientModules(root);
    await expect(discoverClients({ modules })).rejects.toThrow(
      /factory call did not register at module load/,
    );
  }, 60000);

  it.each([
    "make()",
    "make({})",
    "make({tableName: unknownName})",
    "const tableName = 'notes'; make({tableName})",
    "const spec = {tableName:'notes'}; make(spec)",
    "make({...spec, tableName:'notes'})",
    "const queries = () => ({read}); make({tableName:'notes', queries})",
    "make({tableName:'notes', mutations() { return {save}; }})",
    "make({tableName:'notes', queries: unknownFactory})",
    "make({tableName:'notes', mutations: () => ({})})",
    "make({tableName:'notes', queries() { return {read}; }})",
  ])(
    "reports the source and supported form for unsupported factory metadata in %s",
    (body) => {
      const root = _fixture({ "src/Client.ts": `${NAMED}\n${body}` });
      expect(() => {
        inventory(root);
      }).toThrow(/Client\.ts:2.*(?:inline|named)/);
    },
  );

  it("keeps factory metadata for a named alias with an inline spec and constant table name", () => {
    const root = _fixture({
      "src/Client.ts": `${NAMED} const TABLE = "notes";
        export const client = wrap(make({tableName: TABLE, queries: () => ({read})}));`,
      "shared/Types.ts": `import type * as Crud from "${FACTORY}";
        import {type createRdbCrudClient} from "${FACTORY}";`,
    });
    expect(findClientModules(root)).toEqual([
      { path: join(root, "src/Client.ts"), factories: 1 },
    ]);
    expect(inventory(root)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          target: "notes",
          kind: "registered",
          transport: "client",
        }),
        expect.objectContaining({
          target: "notes",
          symbol: "read",
          method: "custom-query",
        }),
      ]),
    );
  });
});

describe("application inventory", () => {
  afterEach(CoverageFixtures.removeAll);

  let sites: CallSite[];
  beforeAll(() => {
    sites = inventory(ROOT);
  }, 60000);

  it("the checked-in exceptions exactly match all actual unmanaged operations", () => {
    const baseline = JSON.parse(
      readFileSync(join(ROOT, "shared/sync/exceptions.json"), "utf8"),
    ) as CallSite[];
    checkCoverage(sites, baseline);
    expect(
      baseline.every((site) => {
        return site.line === undefined && site.column === undefined;
      }),
    ).toBe(true);
  });

  it("matches factory registrations to the catalog and records every custom client's operations", () => {
    const catalog = JSON.parse(
      readFileSync(join(ROOT, "shared/sync/catalog.gen.json"), "utf8"),
    ) as Awaited<ReturnType<typeof discoverClients>>;
    const clients = sites.filter((site) => {
      return site.transport === "client";
    });
    const registered = clients.flatMap((site) => {
      return site.kind === "registered" ? [site.target] : [];
    });
    expect(registered.sort()).toEqual(
      catalog.tables
        .map(({ name }) => {
          return name;
        })
        .sort(),
    );
    const custom = new Set(
      clients.flatMap((site) => {
        return site.method.startsWith("custom-") ? [site.target] : [];
      }),
    );
    catalog.tables
      .filter(({ standard }) => {
        return !standard;
      })
      .forEach(({ name }) => {
        expect(custom, name).toContain(name);
      });
  });

  it.each([
    [
      "datasets",
      "query",
      [
        "getSourceDataset",
        "getWithColumns",
        "getAllDatasetsWithColumns",
        "getEditableIds",
      ],
    ],
    [
      "datasets",
      "mutation",
      [
        "insertVirtualDataset",
        "insertCsvFileDataset",
        "insertXlsxFileDataset",
        "insertPdfFileDataset",
        "insertGoogleSheetsDataset",
        "insertOpenDataDataset",
        "insertPostgresTableDataset",
        "fullDelete",
      ],
    ],
    [
      "dashboards",
      "mutation",
      [
        "publishDashboard",
        "validateDashboardSlug",
        "unpublishDashboard",
        "fullDelete",
      ],
    ],
  ])("records the actual %s custom %s methods", (target, kind, expected) => {
    const methods = sites.filter((site) => {
      return (
        site.target === target &&
        site.kind === kind &&
        site.method.startsWith("custom-")
      );
    });
    expect(
      methods
        .map((site) => {
          return site.symbol;
        })
        .sort(),
    ).toEqual([...expected].sort());
    expect(
      methods.every((site) => {
        return !!site.line && !!site.column;
      }),
    ).toBe(true);
  });

  it("keeps both hosted paths, consent requests and titles", () => {
    [
      ["POST", "chat/:workspaceId/messages", "api"],
      ["POST", "chat/:workspaceId/agent/:promptId/api/stream", "stream"],
      ["POST", "chat/:workspaceId/title/:promptId", "api"],
      ["POST", "chat/:workspaceId/extract-measurements", "api"],
      ["POST", "chat/:workspaceId/dictionary-suggestions/:promptId", "api"],
    ].forEach(([method, target, transport]) => {
      expect(sites).toContainEqual(
        expect.objectContaining({ method, target, transport, kind: "live" }),
      );
    });
    expect(sites).toContainEqual(
      expect.objectContaining({
        file: "src/components/privacy/privacy-helpers/SessionSecret.ts",
        target: "chat/:workspaceId/session-secret",
        kind: "live",
        nativeOnly: true,
      }),
    );
    expect(
      sites.filter((site) => {
        return (
          /useClarificationSubmission\.ts$/.test(site.file) &&
          site.kind === "live"
        );
      }),
    ).toEqual([]);
    expect(
      sites.filter((site) => {
        return site.transport === "stream";
      }),
    ).toHaveLength(1);
  });

  it("keeps map and dataset checks beside the conditional dashboard mutation", () => {
    ["maps", "datasets"].forEach((target) => {
      expect(sites).toContainEqual(
        expect.objectContaining({
          file: "src/clients/maps/readChatMap/readChatMap.ts",
          target,
          kind: "query",
          method: "select",
        }),
      );
    });
    expect(sites).toContainEqual(
      expect.objectContaining({
        file: "src/clients/dashboards/updateDashboardRowIfUnchanged.ts",
        target: "dashboards",
        kind: "mutation",
        method: "update",
      }),
    );
  });

  it("keeps all crosswalk tables, both mapping paths and separate editor answers", () => {
    [
      "crosswalks",
      "crosswalks__columns",
      "crosswalks__layouts",
      "crosswalks__datasets",
      "crosswalks__mappings",
    ].forEach((target) => {
      expect(sites).toContainEqual(
        expect.objectContaining({ target, kind: "registered" }),
      );
    });
    expect(sites).toContainEqual(
      expect.objectContaining({
        symbol: "listMappings",
        target: "crosswalks__mappings",
        method: "getAll",
      }),
    );
    expect(sites).toContainEqual(
      expect.objectContaining({
        symbol: "listMappings",
        target: "rpc_crosswalks__list_mappings",
        kind: "procedure",
      }),
    );
    expect(sites).toContainEqual(
      expect.objectContaining({
        symbol: "hasUnreadableDatasets",
        target: "rpc_crosswalks__has_unreadable_datasets",
        kind: "procedure",
      }),
    );
    expect(sites).toContainEqual(
      expect.objectContaining({
        symbol: "countHiddenLayouts",
        target: "rpc_crosswalks__count_hidden_layouts",
        kind: "live",
      }),
    );
    expect(sites).toContainEqual(
      expect.objectContaining({
        symbol: "saveContents",
        target: "rpc_crosswalks__save",
        kind: "procedure",
        result: "visibility row: hidden_layout_count, hidden_layout_ids",
      }),
    );
    expect(sites).toContainEqual(
      expect.objectContaining({
        symbol: "saveCombinedDataset",
        target: "rpc_crosswalks__save_combined_dataset",
        kind: "procedure",
      }),
    );
  });

  it("keeps the three legacy-only table readers", () => {
    [
      [
        "src/clients/datasets/GeocodedAddressClient/GeocodedAddressClient.ts",
        "datasets__geocoded_addresses",
      ],
      ["src/clients/UserClient.ts", "user_profiles"],
      ["src/clients/WorkspaceClient.ts", "workspace_memberships"],
    ].forEach(([file, target]) => {
      expect(sites).toContainEqual(
        expect.objectContaining({
          file,
          target,
          kind: "query",
          method: "select",
        }),
      );
    });
    expect(sites).toContainEqual(
      expect.objectContaining({
        symbol: "_readDesktopFoundLocationPage",
        target: "datasets__geocoded_addresses",
        method: "query",
        transport: "sqlite",
      }),
    );
    expect(
      sites.some((site) => {
        return (
          site.transport === "tauri" &&
          /Resend|createBrowserServerApiClient/.test(site.file)
        );
      }),
    ).toBe(false);
  });

  it("validates protected tables against source helpers and schema definitions", () => {
    const sql = readdirSync(join(ROOT, "supabase/schemas"))
      .filter((file) => {
        return file.endsWith(".sql");
      })
      .map((file) => {
        return readFileSync(join(ROOT, "supabase/schemas", file), "utf8");
      })
      .join("\n");
    expect(() => {
      AccessTables.check({
        schemaTables: [
          ...sql.matchAll(/create table(?: if not exists)? public\.(\w+)/gi),
        ].map((match) => {
          return match[1]!;
        }),
        helperTables: sites
          .filter((site) => {
            return site.accessHelper;
          })
          .map((site) => {
            return {
              table: site.target,
              evidence: `${site.file}:${site.line}`,
            };
          }),
      });
    }).not.toThrow();
  });

  it("command-only policy overrides invite grants including delete", async () => {
    const catalog = await discoverClients({ root: ROOT });
    const invites = catalog.tables.find((table) => {
      return table.name === "workspace_invites";
    })!;
    expect(invites.writable).toBe(false);
    expect(invites.deletable).toBe(false);
    expect(
      invites.columns.every((column) => {
        return column.writePolicy === "read_only";
      }),
    ).toBe(true);
  }, 60000);

  it("catalog regeneration never edits the exception baseline", async () => {
    const before = readFileSync(
      join(ROOT, "shared/sync/exceptions.json"),
      "utf8",
    );
    const root = _fixture({});
    await generateCatalog({ root: ROOT, output: join(root, "catalog.json") });
    expect(
      readFileSync(join(ROOT, "shared/sync/exceptions.json"), "utf8"),
    ).toBe(before);
    expect(readFileSync(join(root, "catalog.json"), "utf8")).toBe(
      readFileSync(join(ROOT, "shared/sync/catalog.gen.json"), "utf8"),
    );
  }, 60000);
});
