/** Transport identity follows supported local bindings and semantic syntax. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { propEq } from "@avandar/utils";
import { afterEach, describe, expect, it } from "vitest";
import { BINDING_CASES } from "$/sync/__tests__/CoverageBindingCases.constants.ts";
import { CoverageFixtures } from "$/sync/__tests__/CoverageFixtures.ts";
import { checkCoverage, inventory } from "$/sync/checkCoverage.ts";
import { checkExceptionGrowth } from "$/sync/checkExceptionGrowth.ts";
import { CoverageSource } from "$/sync/CoverageSource/CoverageSource.ts";

function _sites(body: string) {
  return inventory(
    CoverageFixtures.create({
      "src/Probe.ts": `export async function load() { ${body} }`,
      "supabase/functions/ChatRoutes.ts": CoverageFixtures.routes,
    }),
  ).filter(propEq("file", "src/Probe.ts"));
}

afterEach(CoverageFixtures.removeAll);

describe("transport provenance", () => {
  it("retains the auth operation through a long chain of const aliases", () => {
    const aliases = Array.from({ length: 21 }, (_, index) => {
      return `const auth${index + 1} = auth${index};`;
    });
    const sites = _sites(`
      const auth0 = AvaSupabase.db().auth;
      ${aliases.join("\n")}
      auth21.getUser();
    `);
    expect(sites).toMatchObject([
      {
        method: "getUser",
        target: "AvaSupabase.db().auth.getUser",
        transport: "supabase",
        kind: "live",
      },
    ]);
  });

  it.each(BINDING_CASES)(
    "keeps %s identical through const bindings",
    (_label, direct, alias, method, transport, kind) => {
      const baseline = _sites(direct);
      expect(baseline).toHaveLength(1);
      expect(baseline[0]).toMatchObject({ method, transport, kind });
      const current = _sites(alias);
      expect(current.map(CoverageSource.key)).toEqual(
        baseline.map(CoverageSource.key),
      );
      expect(() => {
        checkCoverage(current, baseline);
      }).not.toThrow();
      expect(() => {
        checkExceptionGrowth(current, baseline);
      }).not.toThrow();
    },
  );

  it.each([
    "const client = createClient(url, key); client",
    "const db = config.db; db",
    "let db = AvaSupabase.db(); db",
    "(config.db ?? AvaSupabase.db())",
    "(flag ? config.db : AvaSupabase.db())",
    "(await getClient())",
    "useSupabase()",
    "createSupabaseAdminClient()",
    "const clients = { db: AvaSupabase.db() }; clients.db",
  ])("rejects a commandless delete from %s", (receiver) => {
    const sites = _sites(`${receiver}.from('workspace_memberships').delete();`);
    expect(sites).toMatchObject([
      {
        method: "delete",
        target: "workspace_memberships",
        kind: "mutation",
        transport: "supabase",
      },
    ]);
    expect(() => {
      checkCoverage(sites, sites);
    }).toThrow(/Commandless.*delete workspace_memberships/);
  });

  it.each([
    [
      "const db = config.db; const table = db.from('workspace_memberships'); table.delete();",
      "delete",
    ],
    [
      "const table = AvaSupabase.db().from('workspace_memberships'); removeRow(table);",
      "from",
    ],
    ["const table = AvaSupabase.db().from('workspace_memberships');", "from"],
    [
      "function remove() { table.delete(); } const table = AvaSupabase.db().from('workspace_memberships');",
      "delete",
    ],
    [
      "const table = (AvaSupabase.db().from('workspace_memberships')); table.delete();",
      "delete",
    ],
    [
      "const table = AvaSupabase.db().from('workspace_memberships').eq('id', id); table.delete();",
      "delete",
    ],
  ])("records one table operation for %s", (body, method) => {
    expect(_sites(body)).toMatchObject([
      { method, target: "workspace_memberships", transport: "supabase" },
    ]);
  });

  it.each([
    "const sb = config.client; sb",
    "const clients = { db: AvaSupabase.db() }; clients.db",
  ])("records the storage download from %s", (receiver) => {
    const sites = _sites(`${receiver}.storage.from('avatars').download('x');`);
    expect(sites).toMatchObject([
      {
        method: "download",
        target: "avatars",
        kind: "live",
        transport: "storage",
      },
    ]);
  });

  it.each(["createClient(url, key)", "config.db", "const db = config.db; db"])(
    "records live Supabase methods from %s",
    (receiver) => {
      expect(_sites(`${receiver}.auth.getUser();`)).toMatchObject([
        { method: "getUser", kind: "live", transport: "supabase" },
      ]);
      expect(
        _sites(`${receiver}.functions.invoke('operation');`),
      ).toMatchObject([
        { method: "invoke", kind: "live", transport: "supabase" },
      ]);
      expect(_sites(`${receiver}.channel('updates');`)).toMatchObject([
        { method: "channel", kind: "live", transport: "supabase" },
      ]);
    },
  );

  it.each([
    ["deps.dbClient.auth.getUser()", "getUser"],
    [
      "const client = deps.dbClient; client.functions.invoke('operation')",
      "invoke",
    ],
    ["deps.supabase.channel('updates')", "channel"],
    ["getDeps().dbClient.auth.getUser()", "getUser"],
    [
      "const client = getDeps().dbClient; client.functions.invoke('operation')",
      "invoke",
    ],
    ["getDeps().supabase.channel('updates')", "channel"],
  ])("records live Supabase methods for %s", (body, method) => {
    expect(_sites(body)).toMatchObject([
      { method, kind: "live", transport: "supabase" },
    ]);
  });

  it.each(["globalThis", "self"])(
    "records browser storage on %s",
    (receiver) => {
      const body = `
      ${receiver}.localStorage.setItem('key', 'value');
      ${receiver}.sessionStorage.setItem('key', 'value');
      ${receiver}.indexedDB.open('test');
    `;
      expect(_sites(body)).toMatchObject([
        {
          method: "setItem",
          kind: "local",
          transport: "dexie",
          target: `${receiver}.localStorage.setItem`,
        },
        {
          method: "setItem",
          kind: "local",
          transport: "dexie",
          target: `${receiver}.sessionStorage.setItem`,
        },
        {
          method: "open",
          kind: "local",
          transport: "dexie",
          target: `${receiver}.indexedDB.open`,
        },
      ]);
    },
  );

  it.each([
    "buildDexieLabel()",
    "translate('dexie').toUpperCase()",
    "color.channel('r')",
    "registry.functions.list()",
    "form.auth.focus()",
    "const invoke = callback; invoke()",
    "handlers[key]()",
    "let auth = AvaSupabase.db().auth; auth.getUser()",
    "const holder = {auth:AvaSupabase.db().auth}; holder.auth.getUser()",
    "function read(auth) { auth.getUser(); }",
    "const db = {auth:{focus() {}}}; db.auth.focus()",
    "const {...rest} = AvaSupabase.db(); rest.auth.getUser()",
    "const fetch = cb; fetch('x')",
    "const store = {storage:{from:()=>({list:()=>[]})}}; store.storage.from('names').list()",
    "let bucket = AvaSupabase.db().storage.from('docs'); bucket.download('x')",
    "deps.state.auth.focus()",
    "getDeps().form.auth.focus()",
    "const client = deps.state; client.functions.list()",
    "const deps = {dbClient: {auth: {focus() {}}}}; deps.dbClient.auth.focus()",
    "Array.from('x')",
  ])("does not invent transport provenance for %s", (source) => {
    expect(_sites(source)).toEqual([]);
  });

  it.each([
    [
      "AvaDexie.DB.LocalDataset.where('id').equals(id).toArray()",
      "AvaDexie . DB . LocalDataset . where ( 'other' )\n . equals ( different ) . toArray ( )",
    ],
    ["fetch(buildUrl(a,b))", "fetch((buildUrl( a,\n b )))"],
    [
      "function read(id: string) { fetch(buildUrl('/inbox/' + id)); }",
      "function read(id: string) { fetch(buildUrl(\n  '/inbox/'\n    + (id) )); }",
    ],
    ["fetch(url + '/rows')", "fetch( url\n + '/rows' )"],
    ["fetch(flag ? one : two)", "fetch(flag\n ? one\n : two)"],
    [
      "AvaSupabase.db().storage.from(bucket + '/images').download('x')",
      "AvaSupabase.db().storage.from(bucket\n + '/images').download('x')",
    ],
  ])("keeps semantic identity for %s", (direct, formatted) => {
    const baseline = _sites(direct);
    const current = _sites(formatted);
    expect(baseline).not.toHaveLength(0);
    expect(current.map(CoverageSource.key)).toEqual(
      baseline.map(CoverageSource.key),
    );
    expect(() => {
      checkCoverage(current, baseline);
    }).not.toThrow();
    expect(() => {
      checkExceptionGrowth(current, baseline);
    }).not.toThrow();
  });

  it("does not follow an imported const receiver", () => {
    const root = CoverageFixtures.create({
      "src/transport.ts": "export const auth = AvaSupabase.db().auth;",
      "src/Probe.ts": "import {auth} from './transport'; auth.getUser();",
    });
    expect(inventory(root)).toEqual([]);
  });

  it.each([
    ["fetch(base.concat('/inbox'))", "fetch(base.concat('/outbox'))"],
    [
      "function read(id: string) { fetch(buildUrl('/inbox/' + id)); }",
      "function read(id: string) { fetch(buildUrl('/outbox/' + id)); }",
    ],
    [
      "AvaDexie.DB.LocalDataset.get(id)",
      "AvaDexie.DB.LocalPublicDataset.get(id)",
    ],
    ["AvaDexie.DB.LocalDataset.get(id)", "AvaDexie.DB.LocalDataset.put(row)"],
    [
      "AvaSupabase.db().storage.from('avatars').download('x')",
      "AvaSupabase.db().storage.from('docs').download('x')",
    ],
    [
      "APIClient.post({route:'chat/:workspaceId/messages'})",
      "APIClient.post({route:'chat/:workspaceId/title/:promptId'})",
    ],
  ])("rejects semantic changes to %s", (direct, changed) => {
    const baseline = _sites(direct);
    const current = _sites(changed);
    expect(() => {
      checkCoverage(current, baseline);
    }).toThrow(/unclassified/);
    expect(() => {
      checkExceptionGrowth(current, baseline);
    }).toThrow(/growth/);
  });

  it.each([
    [
      "fetch(flag ? primary('/inbox') : backup(id))",
      "fetch(flag\n ? primary('/inbox')\n : backup( id ))",
      "fetch(flag ? primary('/outbox') : backup(id))",
    ],
    [
      "AvaSupabase.db().storage.from(flag ? bucket('/inbox') : backup(id)).download('file')",
      "AvaSupabase.db().storage.from(flag\n ? bucket('/inbox')\n : backup( id )).download('file')",
      "AvaSupabase.db().storage.from(flag ? bucket('/outbox') : backup(id)).download('file')",
    ],
    [
      "AvaSupabase.db().from(flag ? table('/inbox') : backup(id)).select('id')",
      "AvaSupabase.db().from(flag\n ? table('/inbox')\n : backup( id )).select('id')",
      "AvaSupabase.db().from(flag ? table('/outbox') : backup(id)).select('id')",
    ],
    [
      "AvaSupabase.db().rpc(flag ? procedure('/inbox') : backup(id))",
      "AvaSupabase.db().rpc(flag\n ? procedure('/inbox')\n : backup( id ))",
      "AvaSupabase.db().rpc(flag ? procedure('/outbox') : backup(id))",
    ],
    [
      "fetch(matchLiteral(mode, { first: route('/inbox'), second: backup(id) }))",
      "fetch(matchLiteral(mode, {\n first: route('/inbox'),\n second: backup( id ) }))",
      "fetch(matchLiteral(mode, { first: route('/outbox'), second: backup(id) }))",
    ],
    [
      "AvaSupabase.db().rpc(buildName(a,b))",
      "AvaSupabase.db().rpc((buildName( a,\n b )))",
      "AvaSupabase.db().rpc(buildName(a,c))",
    ],
    [
      "AvaSupabase.db().rpc(makeName(flag ? primary('first') : backup(id)))",
      "AvaSupabase.db().rpc(makeName(\nflag ? primary('first')\n : backup(id)))",
      "AvaSupabase.db().rpc(makeName(flag ? primary('second') : backup(id)))",
    ],
    [
      "AvaSupabase.db().rpc(names[key])",
      "AvaSupabase.db().rpc(names[\n  key\n])",
      "AvaSupabase.db().rpc(names[otherKey])",
    ],
    [
      "AvaSupabase.db().rpc(prefix + (separator || fallback))",
      "AvaSupabase.db().rpc(((prefix)) +\n (((separator) || (fallback))))",
      "AvaSupabase.db().rpc((prefix + separator) || fallback)",
    ],
  ])(
    "uses semantic identity for an unresolved target in %s",
    (source, formatted, changed) => {
      const baseline = _sites(source);
      const rewrapped = _sites(formatted);
      const updated = _sites(changed);

      expect(baseline).toHaveLength(1);
      expect
        .soft(() => {
          checkCoverage(rewrapped, baseline);
        })
        .not.toThrow();
      expect
        .soft(() => {
          checkExceptionGrowth(rewrapped, baseline);
        })
        .not.toThrow();
      expect
        .soft(() => {
          checkCoverage(updated, baseline);
        })
        .toThrow(/unclassified/);
      expect
        .soft(() => {
          checkExceptionGrowth(updated, baseline);
        })
        .toThrow(/growth/);
    },
  );

  it("keeps both gates green after reindenting the real Dexie relation cache", () => {
    const file =
      "src/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache.ts";
    const source = readFileSync(join(CoverageFixtures.ROOT, file), "utf8");
    const baseline = inventory(CoverageFixtures.create({ [file]: source }));
    expect(baseline).toContainEqual(
      expect.objectContaining({
        kind: "local",
        transport: "dexie",
        target: "AvaDexie.DB.transaction",
      }),
    );
    const current = inventory(
      CoverageFixtures.create({ [file]: source.replace(/^ +/gm, "\t") }),
    );
    expect(() => {
      checkCoverage(current, baseline);
    }).not.toThrow();
    expect(() => {
      checkExceptionGrowth(current, baseline);
    }).not.toThrow();
  });
});
