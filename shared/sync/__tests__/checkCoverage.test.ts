/** Coverage gates report the exact new operation requiring registration. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { AccessTables } from "$/sync/accessTables.ts";
import { checkBaselineHistory, checkCoverage, inventory } from "$/sync/checkCoverage.ts";
import { discoverClients, generateCatalog } from "$/sync/collect.ts";
import type { CallSite } from "$/sync/checkCoverage.ts";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const FIXTURES: string[] = [];
const CLOUD_CALL: CallSite = {
  file: "src/features/Unregistered.ts", symbol: "loadRows", method: "select",
  target: "datasets", kind: "query", owner: "datasets",
};

function _fixture(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), "sync-coverage-"));
  FIXTURES.push(root);
  Object.entries(files).forEach(([file, text]) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  });
  return root;
}

function _routes(): string {
  return `export const ChatRoutes = defineRoutes("chat", {
    "/:workspaceId/messages": { POST: handler },
    "/:workspaceId/title/:promptId": { POST: handler },
    "/:workspaceId/session-secret": { GET: handler },
  });`;
}

afterEach(() => { FIXTURES.splice(0).forEach((path) => { rmSync(path, { recursive: true, force: true }); }); });

describe("sync coverage", () => {
  it("A new direct cloud call fails with its site", () => {
    expect(() => { checkCoverage([CLOUD_CALL], []); }).toThrow(/unclassified/);
    expect(() => { checkCoverage([CLOUD_CALL], []); }).toThrow(/src\/features\/Unregistered\.ts.*loadRows.*datasets/);
  });

  it("discovers a new direct call instead of accepting a known import", () => {
    const root = _fixture({ "src/features/Rows.ts": `import { AvaSupabase as db } from "$/db/supabase/AvaSupabase";
export async function loadRows() { return db.db().from("datasets").select("id"); }` });
    const current = inventory(root);
    const baseline = current.filter((site) => { return site.kind === "import"; });
    expect(() => { checkCoverage(current, baseline); }).toThrow(/Rows\.ts:2.*loadRows.*select.*datasets/);
  });

  it("rejects a new raw feature import with its module and file", () => {
    const root = _fixture({ "src/features/Raw.ts": 'import { createClient } from "@supabase/supabase-js";' });
    expect(() => { checkCoverage(inventory(root), []); }).toThrow(/Raw\.ts.*supabase-js/);
  });

  it("finds dynamic raw imports and aliased native invocations", () => {
    const root = _fixture({ "src/features/Native.ts": `import { invoke as nativeCall } from "@tauri-apps/api/core";
export async function load() { await import("@supabase/supabase-js"); return nativeCall("read_rows"); }` });
    const sites = inventory(root);
    expect(sites.filter((site) => { return site.kind === "import"; })).toHaveLength(2);
    expect(sites).toContainEqual(expect.objectContaining({ method: "invoke", target: "read_rows", transport: "tauri" }));
  });

  it("finds a mutation on an aliased query builder", () => {
    const root = _fixture({ "src/features/Rows.ts": `export function save(remote) {
const rows = remote.from("workspace_invites"); return rows.delete(); }` });
    const sites = inventory(root);
    expect(sites).toContainEqual(expect.objectContaining({ target: "workspace_invites", kind: "mutation", method: "delete" }));
    expect(() => { checkCoverage(sites, sites); }).toThrow(/Commandless/);
  });

  it.each(["react", "$/models/Workspace/Workspace.ts"])("rejects %s inside the generic core", (module) => {
    const root = _fixture({ "packages/shared/sync/src/Core.ts": `import { value } from "${module}";` });
    expect(() => { inventory(root); }).toThrow(/Generic sync package.*Core\.ts/);
  });

  it("rejects a commandless access-table mutation even when listed as an exception", () => {
    const root = _fixture({ "src/features/Raw.ts": 'export function save(dbClient) { return dbClient.from("workspace_invites").delete(); }' });
    const sites = inventory(root);
    expect(() => { checkCoverage(sites, sites); }).toThrow(/Commandless.*Raw\.ts.*workspace_invites/);
  });

  it("rejects an arbitrary command label on a protected mutation", () => {
    const site: CallSite = { ...CLOUD_CALL, target: "workspace_invites", kind: "mutation", command: "invented" };
    expect(() => { checkCoverage([site], [site]); }).toThrow(/Commandless/);
  });

  it("rejects a helper table removed from command-only metadata", () => {
    const root = _fixture({ "src/clients/permissions/Helper.ts": 'export function readRoles(dbClient) { return dbClient.from("role_group_app_roles").select("app"); }' });
    const helpers = inventory(root).filter((site) => { return site.accessHelper; });
    expect(() => { AccessTables.check({
      schemaTables: AccessTables.definitions.map((table) => { return table.name; }),
      helperTables: helpers.map((site) => { return { table: site.target, evidence: `${site.file}:${site.line}` }; }),
      definitions: AccessTables.definitions.filter((table) => { return table.name !== "role_group_app_roles"; }),
    }); }).toThrow(/Missing helper table role_group_app_roles.*Helper\.ts/);
  });

  it("rejects a missing protected schema table", () => {
    expect(() => { AccessTables.check({ schemaTables: [], helperTables: [] }); }).toThrow(/Protected table resource_shares.*schema/);
  });

  it.each(['"chat/:workspaceId/unknown"', 'unknownPath'])("rejects an unknown route %s with its caller", (route) => {
    const root = _fixture({
      "supabase/functions/chat/ChatRoutes.ts": _routes(),
      "src/features/Unknown.ts": `export function send() { return APIClient.post({ route: ${route} }); }`,
    });
    expect(() => { inventory(root); }).toThrow(/Unknown route.*Unknown\.ts.*send/);
  });

  it("preserves both dynamic typed routes and their HTTP operation", () => {
    const root = _fixture({
      "supabase/functions/chat/ChatRoutes.ts": _routes(),
      "src/features/Chat.ts": `export function send(route: "chat/:workspaceId/messages" | "chat/:workspaceId/title/:promptId") { return APIClient.post({ route }); }`,
    });
    const calls = inventory(root).filter((site) => { return site.transport === "api"; });
    expect(calls.map((site) => { return [site.method, site.target, site.kind]; })).toEqual([
      ["POST", "chat/:workspaceId/messages", "live"], ["POST", "chat/:workspaceId/title/:promptId", "live"],
    ]);
  });

  it("keeps a generic transport method dynamic", () => {
    const root = _fixture({ "src/clients/APIClient.ts": `export function send(route, method) {
return client.invokeFunction({ route, method }); }` });
    expect(inventory(root)).toContainEqual(expect.objectContaining({ method: "request.method", target: "request.route", transport: "api" }));
  });

  it("accepts removing exceptions and moving lines", () => {
    expect(() => { checkCoverage([{ ...CLOUD_CALL, line: 200 }], [CLOUD_CALL, { ...CLOUD_CALL, target: "maps" }]); }).not.toThrow();
  });

  it("rejects an additional identical call", () => {
    expect(() => { checkCoverage([CLOUD_CALL, CLOUD_CALL], [CLOUD_CALL]); }).toThrow(/unclassified/);
  });

  it("rejects changing an operation's classification", () => {
    expect(() => { checkCoverage([{ ...CLOUD_CALL, kind: "mutation" }], [CLOUD_CALL]); }).toThrow(/unclassified/);
  });

  it("a new standard factory needs no exception entry", () => {
    const root = _fixture({ "src/clients/Example.ts": 'export const Example = createRdbCrudClient({ tableName: "examples" });' });
    expect(inventory(root)).toContainEqual(expect.objectContaining({ kind: "registered", target: "examples" }));
    expect(() => { checkCoverage(inventory(root), []); }).not.toThrow();
  });

  it("rejects baseline growth even when a contributor edits the list", () => {
    const root = _fixture({ "shared/sync/exceptions.json": JSON.stringify([CLOUD_CALL]) });
    const git = (args: string[]) => { return execFileSync("git", args, { cwd: root, encoding: "utf8" }); };
    git(["init", "-q"]);
    git(["add", "."]);
    git(["-c", "user.name=Coverage fixture", "-c", "user.email=coverage@example.invalid", "commit", "-qm", "test: initial exceptions"]);
    expect(() => { checkBaselineHistory(root, [CLOUD_CALL, { ...CLOUD_CALL, target: "maps" }]); }).toThrow(/unclassified/);
    expect(() => { checkBaselineHistory(root, []); }).not.toThrow();
    writeFileSync(join(root, ".git/shallow"), git(["rev-parse", "HEAD"]));
    expect(() => { checkBaselineHistory(root, []); }).toThrow(/shallow.*fetch/i);
  });
});

describe("application inventory", () => {
  let sites: CallSite[];
  beforeAll(() => {
    sites = inventory(ROOT);
  });

  it("every actual operation is covered by the shrinking checked-in baseline", () => {
    const baseline = JSON.parse(readFileSync(join(ROOT, "shared/sync/exceptions.json"), "utf8")) as CallSite[];
    checkCoverage(sites, baseline);
    checkBaselineHistory(ROOT, baseline);
  });

  it("keeps both hosted paths, consent requests and titles", () => {
    [
      ["POST", "chat/:workspaceId/messages", "api"],
      ["POST", "chat/:workspaceId/agent/:promptId/api/stream", "stream"],
      ["POST", "chat/:workspaceId/title/:promptId", "api"],
      ["POST", "chat/:workspaceId/extract-measurements", "api"],
      ["POST", "chat/:workspaceId/dictionary-suggestions/:promptId", "api"],
    ].forEach(([method, target, transport]) => {
      expect(sites).toContainEqual(expect.objectContaining({ method, target, transport, kind: "live" }));
    });
    expect(sites).toContainEqual(expect.objectContaining({ file: "src/components/privacy/privacy-helpers/SessionSecret.ts", target: "chat/:workspaceId/session-secret", kind: "live", nativeOnly: true }));
    expect(sites.filter((site) => { return /useClarificationSubmission\.ts$/.test(site.file) && site.kind === "live"; })).toEqual([]);
    expect(sites.filter((site) => { return site.transport === "stream"; })).toHaveLength(1);
  });

  it("keeps map and dataset checks beside the conditional dashboard mutation", () => {
    ["maps", "datasets"].forEach((target) => {
      expect(sites).toContainEqual(expect.objectContaining({ file: "src/clients/maps/readChatMap/readChatMap.ts", target, kind: "query", method: "select" }));
    });
    expect(sites).toContainEqual(expect.objectContaining({ file: "src/clients/dashboards/updateDashboardRowIfUnchanged.ts", target: "dashboards", kind: "mutation", method: "update" }));
  });

  it("keeps all crosswalk tables, both mapping paths and separate editor answers", () => {
    ["crosswalks", "crosswalks__columns", "crosswalks__layouts", "crosswalks__datasets", "crosswalks__mappings"].forEach((target) => {
      expect(sites).toContainEqual(expect.objectContaining({ target, kind: "registered" }));
    });
    expect(sites).toContainEqual(expect.objectContaining({ symbol: "listMappings", target: "crosswalks__mappings", method: "getAll" }));
    expect(sites).toContainEqual(expect.objectContaining({ symbol: "listMappings", target: "rpc_crosswalks__list_mappings", kind: "procedure" }));
    expect(sites).toContainEqual(expect.objectContaining({ symbol: "hasUnreadableDatasets", target: "rpc_crosswalks__has_unreadable_datasets", kind: "procedure" }));
    expect(sites).toContainEqual(expect.objectContaining({ symbol: "countHiddenLayouts", target: "rpc_crosswalks__count_hidden_layouts", kind: "live" }));
    expect(sites).toContainEqual(expect.objectContaining({ symbol: "saveContents", target: "rpc_crosswalks__save", kind: "procedure", result: "visibility row: hidden_layout_count, hidden_layout_ids" }));
    expect(sites).toContainEqual(expect.objectContaining({ symbol: "saveCombinedDataset", target: "rpc_crosswalks__save_combined_dataset", kind: "procedure" }));
  });

  it("keeps the three legacy-only table readers", () => {
    [
      ["src/clients/datasets/GeocodedAddressClient/GeocodedAddressClient.ts", "datasets__geocoded_addresses"],
      ["src/clients/UserClient.ts", "user_profiles"],
      ["src/clients/WorkspaceClient.ts", "workspace_memberships"],
    ].forEach(([file, target]) => {
      expect(sites).toContainEqual(expect.objectContaining({ file, target, kind: "query", method: "select" }));
    });
    expect(sites).toContainEqual(expect.objectContaining({ symbol: "_readDesktopFoundLocationPage", target: "datasets__geocoded_addresses", method: "query", transport: "sqlite" }));
    expect(sites.some((site) => { return site.transport === "tauri" && /Resend|createBrowserServerApiClient/.test(site.file); })).toBe(false);
  });

  it("validates protected tables against source helpers and schema definitions", () => {
    const sql = readdirSync(join(ROOT, "supabase/schemas")).filter((file) => { return file.endsWith(".sql"); }).map((file) => { return readFileSync(join(ROOT, "supabase/schemas", file), "utf8"); }).join("\n");
    AccessTables.check({
      schemaTables: [...sql.matchAll(/create table(?: if not exists)? public\.(\w+)/gi)].map((match) => { return match[1]!; }),
      helperTables: sites.filter((site) => { return site.accessHelper; }).map((site) => { return { table: site.target, evidence: `${site.file}:${site.line}` }; }),
    });
  });

  it("command-only policy overrides invite grants including delete", async () => {
    const catalog = await discoverClients({ root: ROOT });
    const invites = catalog.tables.find((table) => { return table.name === "workspace_invites"; })!;
    expect(invites.writable).toBe(false);
    expect(invites.deletable).toBe(false);
    expect(invites.columns.every((column) => { return column.writePolicy === "read_only"; })).toBe(true);
    expect(catalog.tables).toHaveLength(40);
    expect(catalog.tables.filter((table) => { return table.standard; })).toHaveLength(23);
  }, 60000);

  it("catalog regeneration never edits the exception baseline", async () => {
    const before = readFileSync(join(ROOT, "shared/sync/exceptions.json"), "utf8");
    const root = _fixture({});
    await generateCatalog({ root: ROOT, output: join(root, "catalog.json") });
    expect(readFileSync(join(ROOT, "shared/sync/exceptions.json"), "utf8")).toBe(before);
    expect(readFileSync(join(root, "catalog.json"), "utf8")).toBe(readFileSync(join(ROOT, "shared/sync/catalog.gen.json"), "utf8"));
  }, 60000);
});
