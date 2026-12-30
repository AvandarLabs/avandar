/** Coverage gates report the exact new operation requiring registration. */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { AccessTables } from "$/sync/accessTables.ts";
import { checkCoverage, inventory } from "$/sync/checkCoverage.ts";
import { discoverClients, generateCatalog } from "$/sync/collect.ts";
import { CoverageFixtures } from "$/sync/__tests__/CoverageFixtures.ts";
import type { CallSite } from "$/sync/checkCoverage.ts";

const ROOT = CoverageFixtures.ROOT;
const CLOUD_CALL: CallSite = {
  file: "src/features/Unregistered.ts", symbol: "loadRows", method: "select",
  target: "datasets", kind: "query", owner: "datasets",
};

const _fixture = CoverageFixtures.create;
afterEach(CoverageFixtures.removeAll);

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

  it.each(['api["post"]', "api[verb]", "api[fixed]", 'sdk["APIClient"][verb]'])("rejects an extra indexed %s operation with its import covered", (call) => {
    const root = _fixture({
      "supabase/functions/chat/ChatRoutes.ts": CoverageFixtures.routes,
      "src/features/Chat.ts": `import { APIClient as api } from "@/clients/APIClient";
import * as sdk from "@/clients/APIClient";
const verb = "post" as const, fixed = "post" as "post" | "get";
export function send() { api.post({ route: "chat/:workspaceId/messages" });
  return ${call}({ route: "chat/:workspaceId/messages" }); }`,
    });
    const sites = inventory(root);
    const baseline = sites.filter((site) => { return site.kind !== "live" || site.line === 4; });
    expect(() => { checkCoverage(sites, baseline); }).toThrow(/unclassified live.*Chat\.ts:5.*send.*POST.*chat\/:workspaceId\/messages/);
  });

  it.each([
    "api[method](request)",
    "api[method]({ route })",
    "db[method](request)",
    'db.from("datasets")[method](request)',
    "http[method](request)",
    "transport[method](request)",
    "remote[method](request)",
  ])("rejects an unresolved indexed method in %s with a remedy", (call) => {
    const root = _fixture({ "src/features/Dynamic.ts": `import { APIClient as api } from "@/clients/APIClient";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import * as http from "@tauri-apps/plugin-http";
const db = AvaSupabase.db();
export function send(method, request, route, transport: typeof api, remote: SupabaseClient) { return ${call}; }` });
    expect(() => { inventory(root); }).toThrow(/Unknown indexed method.*Dynamic\.ts:5.*send.*literal/);
  });

  it("recognizes an indexed native global through its constant receiver key", () => {
    const root = _fixture({ "src/desktop/Native.ts": `const sdk = "__TAURI__";
export function read() { return window[sdk]["invoke"]("read_rows"); }` });
    expect(inventory(root)).toContainEqual(expect.objectContaining({
      method: "invoke", target: "read_rows", transport: "tauri", kind: "registered",
    }));
  });

  it("ignores an unrelated indexed callback even with a shadowed SDK import", () => {
    const root = _fixture({ "src/desktop/Handlers.ts": `import * as handlers from "@tauri-apps/api/core";
export function run(handlers, name) { handlers[name](); }` });
    expect(inventory(root).map((site) => { return site.method; })).toEqual(["import"]);
  });

  it.each([
    "api[key]()",
    "Array.from(api)[key]()",
    "handlers[key]({ route })",
    'api[key]({ route: "/settings" })',
  ])("ignores an unrelated indexed callback in %s", (call) => {
    const root = _fixture({ "src/features/Callback.ts": `import { APIClient as api } from "@/clients/APIClient";
export function run(api, handlers, key, route) { ${call}; }` });
    let sites: CallSite[] = [];
    expect(() => { sites = inventory(root); }).not.toThrow();
    expect(sites.map((site) => { return site.method; })).toEqual(["import"]);
  });

  it("keeps indexed database and storage operations distinct across chains and builder variables", () => {
    const root = _fixture({ "src/features/Rows.ts": `import { AvaSupabase as remote } from "$/db/supabase/AvaSupabase";
export function load() {
  const db = remote["db"]();
  const rows = db["from"]("datasets");
  const select = "select";
  rows[select]("id");
  (db["from"]("maps"))["update"]({ name: "new" });
  db["storage"]["from"]("avatars")["upload"]("image", image);
  db["auth"]["getUser"]();
  db["rpc"]("rpc_probe");
  window["fetch"]("https://fixture.invalid/rows");
}` });
    const sites = inventory(root);
    expect(sites.map((site) => { return [site.transport, site.method, site.target]; })).toEqual(expect.arrayContaining([
      ["supabase", "select", "datasets"], ["supabase", "update", "maps"],
      ["storage", "upload", "avatars"], ["supabase", "getUser", "db.auth.getUser"],
      ["supabase", "rpc", "rpc_probe"], ["fetch", "GET", "https://fixture.invalid/rows"],
    ]));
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

  it.each(["src/desktop", "shared/platform"])("registers native adapters in %s", (directory) => {
    const root = _fixture({ [`${directory}/Read.ts`]: `import { invoke as read } from "@tauri-apps/api/core";
export const load = () => read("read_rows");` });
    const sites = inventory(root);
    expect(sites).toHaveLength(2);
    expect(sites.every((site) => { return site.kind === "registered"; })).toBe(true);
    expect(() => { checkCoverage(sites, []); }).not.toThrow();
  });

  it("keeps native calls outside the adapters classified explicitly", () => {
    const root = _fixture({ "src/components/Read.ts": `import { invoke as read } from "@tauri-apps/api/core";
export const load = () => read("read_rows");` });
    expect(inventory(root).map((site) => { return site.kind; })).toEqual(["import", "live"]);
  });

  describe.each(["src/desktop", "shared/platform", "src/components"])("Tauri HTTP in %s", (directory) => {
    it.each([
      ["{ fetch }", "fetch"],
      ["{ fetch as doFetch }", "doFetch"],
      ["* as http", "http.fetch"],
      ["* as http", 'http["fetch"]'],
    ])("classifies %s via %s by its SDK origin", (binding, call) => {
      const root = _fixture({ [`${directory}/Http.ts`]: `import ${binding} from "@tauri-apps/plugin-http";
export const load = () => ${call}("https://fixture.invalid/rows", { method: "POST" });` });
      const sites = inventory(root);
      const adapter = directory !== "src/components";
      expect(sites).toContainEqual(expect.objectContaining({
        method: "fetch", target: "https://fixture.invalid/rows", transport: "tauri",
        kind: adapter ? "registered" : "live",
      }));
      expect(sites).toContainEqual(expect.objectContaining({
        method: "import", target: "@tauri-apps/plugin-http",
        kind: adapter ? "registered" : "import",
      }));
      if (adapter) {
        expect(() => { checkCoverage(sites, []); }).not.toThrow();
      } else {
        const imports = sites.filter((site) => { return site.kind === "import"; });
        expect(() => { checkCoverage(sites, imports); }).toThrow(/unclassified live.*Http\.ts.*fetch/);
      }
    });
  });

  it.each(["src/desktop", "shared/platform"])("keeps unshadowed ordinary fetch live in %s", (directory) => {
    const root = _fixture({ [`${directory}/Http.ts`]: `import { fetch as nativeFetch } from "@tauri-apps/plugin-http";
export const load = () => fetch("https://fixture.invalid/rows", { method: "POST" });` });
    const sites = inventory(root);
    expect(sites).toContainEqual(expect.objectContaining({
      method: "POST", target: "https://fixture.invalid/rows", kind: "live", transport: "fetch",
    }));
    expect(() => { checkCoverage(sites, []); }).toThrow(/unclassified live.*Http\.ts.*POST/);
  });

  describe.each(["src/desktop", "shared/platform"])("shadowed native imports in %s", (directory) => {
    it.each([
      ["a fetch parameter", "{ fetch }", "function load(fetch) { return fetch(URL); }"],
      ["a local fetch", "{ fetch }", "function load() { const fetch = request; return fetch(URL); }"],
      ["an alias parameter", "{ fetch as doFetch }", "function load(doFetch) { return doFetch(URL); }"],
      ["a namespace parameter", "* as http", "function load(http) { return http.fetch(URL); }"],
      ["an indexed namespace parameter", "* as http", 'function load(http) { return http["fetch"](URL); }'],
      ["a local namespace", "* as http", "function load() { const http = { fetch: request }; return http.fetch(URL); }"],
      ["a native-global-spelled namespace parameter", "* as __TAURI__", "function load(__TAURI__) { return __TAURI__.fetch(URL); }"],
    ])("keeps %s classified as ordinary HTTP", (_label, binding, body) => {
      const root = _fixture({ [`${directory}/Shadow.ts`]: `import ${binding} from "@tauri-apps/plugin-http";
const URL = "https://fixture.invalid/rows";
export ${body}` });
      const sites = inventory(root);
      expect(sites).toContainEqual(expect.objectContaining({
        file: `${directory}/Shadow.ts`, symbol: "load", method: "GET",
        target: "https://fixture.invalid/rows", kind: "live", transport: "fetch",
      }));
      expect(() => { checkCoverage(sites, []); }).toThrow(/unclassified live.*Shadow\.ts.*GET/);
    });
  });

  it("retains privacy restrictions beside feature data import restrictions", () => {
    const diagnostics = CoverageFixtures.lintImports();
    ["issueAckToken", "registerAck", "@supabase/supabase-js", "dexie", "@tauri-apps/api/core"].forEach((name) => {
      expect(diagnostics).toContain(name);
    });
    expect(diagnostics).toContain("Privacy chokepoint");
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
      "supabase/functions/chat/ChatRoutes.ts": CoverageFixtures.routes,
      "src/features/Unknown.ts": `export function send() { return APIClient.post({ route: ${route} }); }`,
    });
    expect(() => { inventory(root); }).toThrow(/Unknown route.*Unknown\.ts.*send/);
  });

  it("preserves both dynamic typed routes and their HTTP operation", () => {
    const root = _fixture({
      "supabase/functions/chat/ChatRoutes.ts": CoverageFixtures.routes,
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

  it("accepts matching entries after moving source lines", () => {
    expect(() => { checkCoverage([{ ...CLOUD_CALL, line: 200 }], [CLOUD_CALL]); }).not.toThrow();
  });

  it("rejects stale exceptions with their site and removal remedy", () => {
    expect(() => { checkCoverage([], [CLOUD_CALL]); }).toThrow(/Stale.*Unregistered\.ts.*loadRows.*Remove/);
    expect(() => { checkCoverage([CLOUD_CALL], [CLOUD_CALL, CLOUD_CALL]); }).toThrow(/Stale/);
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

  it("records only returned custom operations from named and delegated factories", () => {
    const sites = inventory(_fixture(CoverageFixtures.factoryFiles));
    const operations = sites.filter((site) => { return site.method.startsWith("custom-"); });
    expect(operations.map((site) => { return [site.symbol, site.kind]; }).sort()).toEqual([
      ["getIds", "query"], ["getRows", "query"], ["remove", "mutation"], ["save", "mutation"],
    ]);
    expect(operations.find((site) => { return site.symbol === "getRows"; })).toMatchObject({
      file: "src/clients/queries.ts", line: 2, owner: "clients",
    });
  });
});

describe("application inventory", () => {
  let sites: CallSite[];
  beforeAll(() => {
    sites = inventory(ROOT);
  }, 60000);

  it("the checked-in exceptions exactly match all actual unmanaged operations", () => {
    const baseline = JSON.parse(readFileSync(join(ROOT, "shared/sync/exceptions.json"), "utf8")) as CallSite[];
    checkCoverage(sites, baseline);
    expect(baseline.every((site) => { return site.line === undefined && site.column === undefined; })).toBe(true);
  });

  it.each([
    ["datasets", "query", ["getSourceDataset", "getWithColumns", "getAllDatasetsWithColumns", "getEditableIds"]],
    ["datasets", "mutation", ["insertVirtualDataset", "insertCsvFileDataset", "insertXlsxFileDataset", "insertPdfFileDataset", "insertGoogleSheetsDataset", "insertOpenDataDataset", "insertPostgresTableDataset", "fullDelete"]],
    ["dashboards", "mutation", ["publishDashboard", "validateDashboardSlug", "unpublishDashboard", "fullDelete"]],
  ])("records the actual %s custom %s methods", (target, kind, expected) => {
    const methods = sites.filter((site) => {
      return site.target === target && site.kind === kind && site.method.startsWith("custom-");
    });
    expect(methods.map((site) => { return site.symbol; }).sort()).toEqual([...expected].sort());
    expect(methods.every((site) => { return !!site.line && !!site.column; })).toBe(true);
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
