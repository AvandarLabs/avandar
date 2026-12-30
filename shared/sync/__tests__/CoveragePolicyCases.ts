/** Coverage policy rejects protected writes, unknown routes and stale lists. */
import { afterEach, describe, expect, it } from "vitest";
import { CoverageFixtures } from "$/sync/__tests__/CoverageFixtures.ts";
import { AccessTables } from "$/sync/accessTables.ts";
import { checkCoverage, inventory } from "$/sync/checkCoverage.ts";
import type { CallSite } from "$/sync/checkCoverage.ts";

const CLOUD_CALL: CallSite = {
  file: "src/features/Unregistered.ts",
  symbol: "loadRows",
  method: "select",
  target: "datasets",
  kind: "query",
  owner: "datasets",
};
const _fixture = CoverageFixtures.create;
describe("sync coverage policy", () => {
  afterEach(CoverageFixtures.removeAll);

  it("retains privacy restrictions beside feature data import restrictions", () => {
    const diagnostics = CoverageFixtures.lintImports();
    [
      "issueAckToken",
      "registerAck",
      "@supabase/supabase-js",
      "dexie",
      "@tauri-apps/api/core",
    ].forEach((name) => {
      expect(diagnostics).toContain(name);
    });
    expect(diagnostics).toContain("Privacy chokepoint");
  });

  it("finds a mutation on an aliased query builder", () => {
    const root = _fixture({
      "src/features/Rows.ts": `export function save(remote) {
const rows = remote.from("workspace_invites"); return rows.delete(); }`,
    });
    const sites = inventory(root);
    expect(sites).toContainEqual(
      expect.objectContaining({
        target: "workspace_invites",
        kind: "mutation",
        method: "delete",
      }),
    );
    expect(() => {
      checkCoverage(sites, sites);
    }).toThrow(/Commandless/);
  });

  it.each(["react", "$/models/Workspace/Workspace.ts"])(
    "rejects %s inside the generic core",
    (module) => {
      const root = _fixture({
        "packages/shared/sync/src/Core.ts": `import { value } from "${module}";`,
      });
      expect(() => {
        inventory(root);
      }).toThrow(/Generic sync package.*Core\.ts/);
    },
  );

  it("rejects a commandless access-table mutation even when listed as an exception", () => {
    const root = _fixture({
      "src/features/Raw.ts":
        'export function save(dbClient) { return dbClient.from("workspace_invites").delete(); }',
    });
    const sites = inventory(root);
    expect(() => {
      checkCoverage(sites, sites);
    }).toThrow(/Commandless.*Raw\.ts.*workspace_invites/);
  });

  it("rejects an arbitrary command label on a protected mutation", () => {
    const site: CallSite = {
      ...CLOUD_CALL,
      target: "workspace_invites",
      kind: "mutation",
      command: "invented",
    };
    expect(() => {
      checkCoverage([site], [site]);
    }).toThrow(/Commandless/);
  });

  it("rejects a helper table removed from command-only metadata", () => {
    const root = _fixture({
      "src/clients/permissions/Helper.ts":
        'export function readRoles(dbClient) { return dbClient.from("role_group_app_roles").select("app"); }',
    });
    const helpers = inventory(root).filter((site) => {
      return site.accessHelper;
    });
    expect(() => {
      AccessTables.check({
        schemaTables: AccessTables.definitions.map((table) => {
          return table.name;
        }),
        helperTables: helpers.map((site) => {
          return { table: site.target, evidence: `${site.file}:${site.line}` };
        }),
        definitions: AccessTables.definitions.filter((table) => {
          return table.name !== "role_group_app_roles";
        }),
      });
    }).toThrow(/Missing helper table role_group_app_roles.*Helper\.ts/);
  });

  it("rejects a missing protected schema table", () => {
    expect(() => {
      AccessTables.check({ schemaTables: [], helperTables: [] });
    }).toThrow(/Protected table resource_shares.*schema/);
  });

  it.each(['"chat/:workspaceId/unknown"', "unknownPath"])(
    "rejects an unknown route %s with its caller",
    (route) => {
      const root = _fixture({
        "supabase/functions/chat/ChatRoutes.ts": CoverageFixtures.routes,
        "src/features/Unknown.ts": `export function send() { return APIClient.post({ route: ${route} }); }`,
      });
      expect(() => {
        inventory(root);
      }).toThrow(/Unknown route.*Unknown\.ts.*send/);
    },
  );

  it.each([
    "APIClient.post({ route: flag ? 'chat/:workspaceId/messages' : opaque() })",
    "APIClient.post({ route: flag ? opaque() : 'chat/:workspaceId/messages' })",
    "APIClient.post({ route: matchLiteral(kind, {read: 'chat/:workspaceId/messages', write: opaque()}) })",
    "const route = flag ? 'chat/:workspaceId/messages' : opaque(); APIClient.post({ route })",
    "const path = flag ? 'chat/:workspaceId/messages' : opaque(); APIClient.post({ route: path })",
    "const nested = flag ? 'chat/:workspaceId/messages' : opaque(); const r = nested; APIClient.post({ route: r })",
    "const route = 'chat/:workspaceId/messages'; APIClient.post({ route })",
    "APIClient.post({ route: opaque() })",
    "APIClient.post({ route: opaque() ?? 'chat/:workspaceId/messages' })",
    "APIClient.post({ route: typed })",
    "fetchEdgeFunctionRoute({method:'POST', path: flag ? 'chat/:workspaceId/messages' : opaque()})",
    "streamProxy(input, signal, {proxyUrl: flag ? 'chat' : opaque()})",
  ])("rejects an unknown route alternative in %s", (body) => {
    const root = _fixture({
      "supabase/functions/chat/ChatRoutes.ts": `${CoverageFixtures.routes}
        defineRoutes("chat", { "/api/stream": { POST: handler } });`,
      "src/features/Partial.ts": `export function send(typed: "chat/:workspaceId/messages" | "chat/:workspaceId/unknown") { ${body} }`,
    });
    expect(() => {
      inventory(root);
    }).toThrow(/Unknown route.*Partial\.ts.*send/);
  });

  it.each([
    ["'chat/:workspaceId/messages'", ["chat/:workspaceId/messages"]],
    ["`chat/${id}/messages`", ["chat/:workspaceId/messages"]],
    [
      "flag ? 'chat/:workspaceId/messages' : 'chat/:workspaceId/title/:promptId'",
      ["chat/:workspaceId/messages", "chat/:workspaceId/title/:promptId"],
    ],
    [
      "matchLiteral(kind, {first:'chat/:workspaceId/messages', second:'chat/:workspaceId/title/:promptId'})",
      ["chat/:workspaceId/messages", "chat/:workspaceId/title/:promptId"],
    ],
  ] as const)("keeps known routes from %s", (expression, expected) => {
    const root = _fixture({
      "supabase/functions/chat/ChatRoutes.ts": CoverageFixtures.routes,
      "src/features/Routes.ts": `export function send(id: string) { const r = ${expression}; APIClient.post({ route: r }); }`,
    });
    expect(
      inventory(root).flatMap((site) => {
        return site.transport === "api" ? [site.target] : [];
      }),
    ).toEqual(expected);
  });

  it("keeps a known route through a second const alias", () => {
    const root = _fixture({
      "supabase/functions/chat/ChatRoutes.ts": CoverageFixtures.routes,
      "src/features/Routes.ts": `const first = 'chat/:workspaceId/messages';
        const r = first; APIClient.post({ route: r });`,
    });
    expect(inventory(root)).toContainEqual(
      expect.objectContaining({
        transport: "api",
        target: "chat/:workspaceId/messages",
      }),
    );
  });

  it.each([
    "flag ? 'workspace_invites' : opaque()",
    "matchLiteral(kind, {known: 'workspace_invites', other: opaque()})",
  ])(
    "keeps the protected table alternative beside an unresolved target in %s",
    (expression) => {
      const root = _fixture({
        "src/features/Rows.ts": `db.from(${expression}).delete();`,
      });
      const sites = inventory(root);
      expect(
        sites.map(({ target }) => {
          return target;
        }),
      ).toEqual(["dynamic:unresolved", "workspace_invites"]);
      expect(() => {
        checkCoverage(sites, sites);
      }).toThrow(/Commandless.*workspace_invites/);
    },
  );

  it("preserves both dynamic typed routes and their HTTP operation", () => {
    const root = _fixture({
      "supabase/functions/chat/ChatRoutes.ts": CoverageFixtures.routes,
      "src/features/Chat.ts": `export function send(route: "chat/:workspaceId/messages" | "chat/:workspaceId/title/:promptId") { return APIClient.post({ route }); }`,
    });
    const calls = inventory(root).filter((site) => {
      return site.transport === "api";
    });
    expect(
      calls.map((site) => {
        return [site.method, site.target, site.kind];
      }),
    ).toEqual([
      ["POST", "chat/:workspaceId/messages", "live"],
      ["POST", "chat/:workspaceId/title/:promptId", "live"],
    ]);
  });

  it.each(["src/clients/APIClient.ts", "shared/ServerApiClient/send.ts"])(
    "keeps a generic transport method dynamic in %s",
    (file) => {
      const root = _fixture({
        [file]: `export function send(route, method) {
return client.invokeFunction({ route, method }); }`,
      });
      expect(inventory(root)).toContainEqual(
        expect.objectContaining({
          method: "request.method",
          target: "request.route",
          transport: "api",
        }),
      );
    },
  );

  it("accepts matching entries after moving source lines", () => {
    expect(() => {
      checkCoverage([{ ...CLOUD_CALL, line: 200 }], [CLOUD_CALL]);
    }).not.toThrow();
  });

  it("rejects stale exceptions with their site and removal remedy", () => {
    expect(() => {
      checkCoverage([], [CLOUD_CALL]);
    }).toThrow(/Stale.*Unregistered\.ts.*loadRows.*Remove/);
    expect(() => {
      checkCoverage([CLOUD_CALL], [CLOUD_CALL, CLOUD_CALL]);
    }).toThrow(/Stale/);
  });

  it("rejects an additional identical call", () => {
    expect(() => {
      checkCoverage([CLOUD_CALL, CLOUD_CALL], [CLOUD_CALL]);
    }).toThrow(/unclassified/);
  });

  it("rejects changing an operation's classification", () => {
    expect(() => {
      checkCoverage([{ ...CLOUD_CALL, kind: "mutation" }], [CLOUD_CALL]);
    }).toThrow(/unclassified/);
  });

  it("a new standard factory needs no exception entry", () => {
    const root = _fixture({
      "src/clients/Example.ts":
        'export const Example = createRdbCrudClient({ tableName: "examples" });',
    });
    expect(inventory(root)).toContainEqual(
      expect.objectContaining({ kind: "registered", target: "examples" }),
    );
    expect(() => {
      checkCoverage(inventory(root), []);
    }).not.toThrow();
  });

  it("records only returned custom operations from named and delegated factories", () => {
    const sites = inventory(_fixture(CoverageFixtures.factoryFiles));
    const operations = sites.filter((site) => {
      return site.method.startsWith("custom-");
    });
    expect(
      operations
        .map((site) => {
          return [site.symbol, site.kind];
        })
        .sort(),
    ).toEqual([
      ["getIds", "query"],
      ["getRows", "query"],
      ["remove", "mutation"],
      ["save", "mutation"],
    ]);
    expect(
      operations.find((site) => {
        return site.symbol === "getRows";
      }),
    ).toMatchObject({
      file: "src/clients/queries.ts",
      line: 2,
      owner: "clients",
    });
  });
});
