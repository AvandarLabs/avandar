/** Coverage gates report the exact new operation requiring registration. */
import { afterEach, describe, expect, it } from "vitest";
import { CoverageFixtures } from "$/sync/__tests__/CoverageFixtures.ts";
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
describe("sync coverage", () => {
  afterEach(CoverageFixtures.removeAll);

  it("A new direct cloud call fails with its site", () => {
    expect(() => {
      checkCoverage([CLOUD_CALL], []);
    }).toThrow(/unclassified/);
    expect(() => {
      checkCoverage([CLOUD_CALL], []);
    }).toThrow(/src\/features\/Unregistered\.ts.*loadRows.*datasets/);
  });

  it("discovers a new direct call instead of accepting a known import", () => {
    const root = _fixture({
      "src/features/Rows.ts": `import { AvaSupabase as db } from "$/db/supabase/AvaSupabase";
export async function loadRows() { return db.db().from("datasets").select("id"); }`,
    });
    const current = inventory(root);
    const baseline = current.filter((site) => {
      return site.kind === "import";
    });
    expect(() => {
      checkCoverage(current, baseline);
    }).toThrow(/Rows\.ts:2.*loadRows.*select.*datasets/);
  });

  it.each(['api["post"]', "api[verb]", "api[fixed]", 'sdk["APIClient"][verb]'])(
    "rejects an extra indexed %s operation with its import covered",
    (call) => {
      const root = _fixture({
        "supabase/functions/chat/ChatRoutes.ts": CoverageFixtures.routes,
        "src/features/Chat.ts": `import { APIClient as api } from "@/clients/APIClient";
import * as sdk from "@/clients/APIClient";
const verb = "post" as const, fixed = "post" as "post" | "get";
export function send() { api.post({ route: "chat/:workspaceId/messages" });
  return ${call}({ route: "chat/:workspaceId/messages" }); }`,
      });
      const sites = inventory(root);
      const baseline = sites.filter((site) => {
        return site.kind !== "live" || site.line === 4;
      });
      expect(() => {
        checkCoverage(sites, baseline);
      }).toThrow(
        /unclassified live.*Chat\.ts:5.*send.*POST.*chat\/:workspaceId\/messages/,
      );
    },
  );

  it.each([
    "api[method](request)",
    "api[method]({ route })",
    "db[method](request)",
    'db.from("datasets")[method](request)',
    "http[method](request)",
    "transport[method](request)",
    "remote[method](request)",
  ])("rejects an unresolved indexed method in %s with a remedy", (call) => {
    const root = _fixture({
      "src/features/Dynamic.ts": `import { APIClient as api } from "@/clients/APIClient";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import * as http from "@tauri-apps/plugin-http";
const db = AvaSupabase.db();
export function send(method, request, route, transport: typeof api, remote: SupabaseClient) { return ${call}; }`,
    });
    expect(() => {
      inventory(root);
    }).toThrow(/Unknown indexed method.*Dynamic\.ts:5.*send.*literal/);
  });

  it("recognizes an indexed native global through its constant receiver key", () => {
    const root = _fixture({
      "src/desktop/Native.ts": `const sdk = "__TAURI__";
export function read() { return window[sdk]["invoke"]("read_rows"); }`,
    });
    expect(inventory(root)).toContainEqual(
      expect.objectContaining({
        method: "invoke",
        target: "read_rows",
        transport: "tauri",
        kind: "registered",
      }),
    );
  });

  it("ignores an unrelated indexed callback even with a shadowed SDK import", () => {
    const root = _fixture({
      "src/desktop/Handlers.ts": `import * as handlers from "@tauri-apps/api/core";
export function run(handlers, name) { handlers[name](); }`,
    });
    expect(
      inventory(root).map((site) => {
        return site.method;
      }),
    ).toEqual(["import"]);
  });

  it.each([
    "api[key]()",
    "Array.from(api)[key]()",
    "handlers[key]({ route })",
    'api[key]({ route: "/settings" })',
  ])("ignores an unrelated indexed callback in %s", (call) => {
    const root = _fixture({
      "src/features/Callback.ts": `import { APIClient as api } from "@/clients/APIClient";
export function run(api, handlers, key, route) { ${call}; }`,
    });
    let sites: CallSite[] = [];
    expect(() => {
      sites = inventory(root);
    }).not.toThrow();
    expect(
      sites.map((site) => {
        return site.method;
      }),
    ).toEqual(["import"]);
  });

  it("keeps indexed database and storage operations distinct across chains and builder variables", () => {
    const root = _fixture({
      "src/features/Rows.ts": `import { AvaSupabase as remote } from "$/db/supabase/AvaSupabase";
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
}`,
    });
    const sites = inventory(root);
    expect(
      sites.map((site) => {
        return [site.transport, site.method, site.target];
      }),
    ).toEqual(
      expect.arrayContaining([
        ["supabase", "select", "datasets"],
        ["supabase", "update", "maps"],
        ["storage", "upload", "avatars"],
        ["supabase", "getUser", "AvaSupabase.db().auth.getUser"],
        ["supabase", "rpc", "rpc_probe"],
        ["fetch", "GET", "https://fixture.invalid/rows"],
      ]),
    );
  });

  it("rejects a new raw feature import with its module and file", () => {
    const root = _fixture({
      "src/features/Raw.ts":
        'import { createClient } from "@supabase/supabase-js";',
    });
    expect(() => {
      checkCoverage(inventory(root), []);
    }).toThrow(/Raw\.ts.*supabase-js/);
  });

  it("finds dynamic raw imports and aliased native invocations", () => {
    const root = _fixture({
      "src/features/Native.ts": `import { invoke as nativeCall } from "@tauri-apps/api/core";
export async function load() { await import("@supabase/supabase-js"); return nativeCall("read_rows"); }`,
    });
    const sites = inventory(root);
    expect(
      sites.filter((site) => {
        return site.kind === "import";
      }),
    ).toHaveLength(2);
    expect(sites).toContainEqual(
      expect.objectContaining({
        method: "invoke",
        target: "read_rows",
        transport: "tauri",
      }),
    );
  });

  it.each(["src/desktop", "shared/platform"])(
    "registers native adapters in %s",
    (directory) => {
      const root = _fixture({
        [`${directory}/Read.ts`]: `import { invoke as read } from "@tauri-apps/api/core";
export const load = () => read("read_rows");`,
      });
      const sites = inventory(root);
      expect(sites).toHaveLength(2);
      expect(
        sites.every((site) => {
          return site.kind === "registered";
        }),
      ).toBe(true);
      expect(() => {
        checkCoverage(sites, []);
      }).not.toThrow();
    },
  );

  it("keeps native calls outside the adapters classified explicitly", () => {
    const root = _fixture({
      "src/components/Read.ts": `import { invoke as read } from "@tauri-apps/api/core";
export const load = () => read("read_rows");`,
    });
    expect(
      inventory(root).map((site) => {
        return site.kind;
      }),
    ).toEqual(["import", "live"]);
  });

  describe.each(["src/desktop", "shared/platform", "src/components"])(
    "Tauri HTTP in %s",
    (directory) => {
      it.each([
        ["{ fetch }", "fetch"],
        ["{ fetch as doFetch }", "doFetch"],
        ["* as http", "http.fetch"],
        ["* as http", 'http["fetch"]'],
      ])("classifies %s via %s by its SDK origin", (binding, call) => {
        const root = _fixture({
          [`${directory}/Http.ts`]: `import ${binding} from "@tauri-apps/plugin-http";
export const load = () => ${call}("https://fixture.invalid/rows", { method: "POST" });`,
        });
        const sites = inventory(root);
        const adapter = directory !== "src/components";
        expect(sites).toContainEqual(
          expect.objectContaining({
            method: "fetch",
            target: "https://fixture.invalid/rows",
            transport: "tauri",
            kind: adapter ? "registered" : "live",
          }),
        );
        expect(sites).toContainEqual(
          expect.objectContaining({
            method: "import",
            target: "@tauri-apps/plugin-http",
            kind: adapter ? "registered" : "import",
          }),
        );
        if (adapter) {
          expect(() => {
            checkCoverage(sites, []);
          }).not.toThrow();
        } else {
          const imports = sites.filter((site) => {
            return site.kind === "import";
          });
          expect(() => {
            checkCoverage(sites, imports);
          }).toThrow(/unclassified live.*Http\.ts.*fetch/);
        }
      });
    },
  );

  it.each(["src/desktop", "shared/platform"])(
    "keeps unshadowed ordinary fetch live in %s",
    (directory) => {
      const root = _fixture({
        [`${directory}/Http.ts`]: `import { fetch as nativeFetch } from "@tauri-apps/plugin-http";
export const load = () => fetch("https://fixture.invalid/rows", { method: "POST" });`,
      });
      const sites = inventory(root);
      expect(sites).toContainEqual(
        expect.objectContaining({
          method: "POST",
          target: "https://fixture.invalid/rows",
          kind: "live",
          transport: "fetch",
        }),
      );
      expect(() => {
        checkCoverage(sites, []);
      }).toThrow(/unclassified live.*Http\.ts.*POST/);
    },
  );

  describe.each(["src/desktop", "shared/platform"])(
    "shadowed native imports in %s",
    (directory) => {
      it.each([
        [
          "a fetch parameter",
          "{ fetch }",
          "function load(fetch) { return fetch(URL); }",
        ],
        [
          "a local fetch",
          "{ fetch }",
          "function load() { const fetch = request; return fetch(URL); }",
        ],
        [
          "an alias parameter",
          "{ fetch as doFetch }",
          "function load(doFetch) { return doFetch(URL); }",
        ],
        [
          "a namespace parameter",
          "* as http",
          "function load(http) { return http.fetch(URL); }",
        ],
        [
          "an indexed namespace parameter",
          "* as http",
          'function load(http) { return http["fetch"](URL); }',
        ],
        [
          "a local namespace",
          "* as http",
          "function load() { const http = { fetch: request }; return http.fetch(URL); }",
        ],
        [
          "a native-global-spelled namespace parameter",
          "* as __TAURI__",
          "function load(__TAURI__) { return __TAURI__.fetch(URL); }",
        ],
      ])("keeps %s classified as ordinary HTTP", (_label, binding, body) => {
        const root = _fixture({
          [`${directory}/Shadow.ts`]: `import ${binding} from "@tauri-apps/plugin-http";
const URL = "https://fixture.invalid/rows";
export ${body}`,
        });
        const sites = inventory(root);
        expect(sites).toContainEqual(
          expect.objectContaining({
            file: `${directory}/Shadow.ts`,
            symbol: "load",
            method: "GET",
            target: "https://fixture.invalid/rows",
            kind: "live",
            transport: "fetch",
          }),
        );
        expect(() => {
          checkCoverage(sites, []);
        }).toThrow(/unclassified live.*Shadow\.ts.*GET/);
      });
    },
  );
});
