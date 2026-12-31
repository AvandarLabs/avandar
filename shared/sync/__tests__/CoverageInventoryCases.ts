/** Application inventory keeps hosted, catalog and protected-table evidence. */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { CoverageFixtures } from "$/sync/__tests__/CoverageFixtures.ts";
import { AccessTables } from "$/sync/accessTables.ts";
import { checkCoverage, inventory } from "$/sync/checkCoverage.ts";
import { generateCatalog } from "$/sync/collect.ts";
import type { CallSite } from "$/sync/checkCoverage.ts";

const ROOT = CoverageFixtures.ROOT;
const _fixture = CoverageFixtures.create;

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
    ) as Awaited<ReturnType<typeof generateCatalog>>;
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

  describe("regenerated catalog", () => {
    const exceptionsPath = join(ROOT, "shared/sync/exceptions.json");
    let exceptionsBefore: string;
    let catalog: Awaited<ReturnType<typeof generateCatalog>>;
    let generatedBytes: string;

    beforeAll(async () => {
      exceptionsBefore = readFileSync(exceptionsPath, "utf8");
      const output = join(_fixture({}), "catalog.json");
      catalog = await generateCatalog({ root: ROOT, output });
      generatedBytes = readFileSync(output, "utf8");
    }, 120000);

    it("command-only policy overrides invite grants including delete", () => {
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
    });

    it("catalog regeneration never edits the exception baseline", () => {
      expect(readFileSync(exceptionsPath, "utf8")).toBe(exceptionsBefore);
      expect(generatedBytes).toBe(
        readFileSync(join(ROOT, "shared/sync/catalog.gen.json"), "utf8"),
      );
    });
  });
});
