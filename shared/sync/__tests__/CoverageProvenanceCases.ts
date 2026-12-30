/** Transport identity follows supported local bindings and semantic syntax. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CoverageFixtures } from "$/sync/__tests__/CoverageFixtures.ts";
import { checkCoverage, inventory } from "$/sync/checkCoverage.ts";
import { checkExceptionGrowth } from "$/sync/checkExceptionGrowth.ts";
import { CoverageSource } from "$/sync/CoverageSource.ts";

function _sites(body: string) {
  return inventory(
    CoverageFixtures.create({
      "src/Probe.ts": `export function load() { ${body} }`,
      "supabase/functions/ChatRoutes.ts": CoverageFixtures.routes,
    }),
  ).filter((site) => {
    return site.file === "src/Probe.ts";
  });
}

const CASES = [
  [
    "auth",
    "AvaSupabase.db().auth.getUser()",
    "const auth = AvaSupabase.db().auth; auth.getUser()",
    "getUser",
    "supabase",
    "live",
  ],
  [
    "destructured auth",
    "AvaSupabase.db().auth.getUser()",
    "const { auth } = AvaSupabase.db(); auth.getUser()",
    "getUser",
    "supabase",
    "live",
  ],
  [
    "auth method",
    "AvaSupabase.db().auth.getUser()",
    "const read = AvaSupabase.db().auth.getUser; read()",
    "getUser",
    "supabase",
    "live",
  ],
  [
    "storage",
    "AvaSupabase.db().storage.from('avatars').upload('x', y)",
    "const storage = AvaSupabase.db().storage; storage.from('avatars').upload('x', y)",
    "upload",
    "storage",
    "live",
  ],
  [
    "destructured storage",
    "AvaSupabase.db().storage.from('avatars').upload('x', y)",
    "const {storage} = AvaSupabase.db(); storage.from('avatars').upload('x', y)",
    "upload",
    "storage",
    "live",
  ],
  [
    "storage bucket",
    "AvaSupabase.db().storage.from('avatars').download('x')",
    "const bucket = AvaSupabase.db().storage.from('avatars'); bucket.download('x')",
    "download",
    "storage",
    "live",
  ],
  [
    "storage method",
    "AvaSupabase.db().storage.from('avatars').download('x')",
    "const read = AvaSupabase.db().storage.from('avatars').download; read('x')",
    "download",
    "storage",
    "live",
  ],
  [
    "functions",
    "AvaSupabase.db().functions.invoke('x')",
    "const fns = AvaSupabase.db().functions; fns.invoke('x')",
    "invoke",
    "supabase",
    "live",
  ],
  [
    "destructured functions",
    "AvaSupabase.db().functions.invoke('x')",
    "const {functions:fns} = AvaSupabase.db(); fns.invoke('x')",
    "invoke",
    "supabase",
    "live",
  ],
  [
    "function method",
    "AvaSupabase.db().functions.invoke('x')",
    "const invoke = AvaSupabase.db().functions.invoke; invoke('x')",
    "invoke",
    "supabase",
    "live",
  ],
  [
    "channel method",
    "AvaSupabase.db().channel('x')",
    "const {channel} = AvaSupabase.db(); channel('x')",
    "channel",
    "supabase",
    "live",
  ],
  [
    "Dexie table",
    "AvaDexie.DB.LocalDataset.put(row)",
    "const table = AvaDexie.DB.LocalDataset; table.put(row)",
    "put",
    "dexie",
    "local",
  ],
  [
    "destructured Dexie table",
    "AvaDexie.DB.LocalDataset.put(row)",
    "const {LocalDataset} = AvaDexie.DB; LocalDataset.put(row)",
    "put",
    "dexie",
    "local",
  ],
  [
    "Dexie method",
    "AvaDexie.DB.LocalDataset.put(row)",
    "const put = AvaDexie.DB.LocalDataset.put; put(row)",
    "put",
    "dexie",
    "local",
  ],
  [
    "local storage",
    "window.localStorage.setItem('x','y')",
    "const store = window.localStorage; store.setItem('x','y')",
    "setItem",
    "dexie",
    "local",
  ],
  [
    "destructured session storage",
    "window.sessionStorage.setItem('x','y')",
    "const {sessionStorage:store} = window; store.setItem('x','y')",
    "setItem",
    "dexie",
    "local",
  ],
  [
    "indexed DB method",
    "indexedDB.open('db')",
    "const open = indexedDB.open; open('db')",
    "open",
    "dexie",
    "local",
  ],
  [
    "fetch",
    "fetch('https://x.invalid/rows')",
    "const request = fetch; request('https://x.invalid/rows')",
    "GET",
    "fetch",
    "live",
  ],
  [
    "destructured fetch",
    "window.fetch('https://x.invalid/rows')",
    "const {fetch:request} = window; request('https://x.invalid/rows')",
    "GET",
    "fetch",
    "live",
  ],
  [
    "API method",
    "APIClient.post({route:'chat/:workspaceId/messages'})",
    "const send = APIClient.post; send({route:'chat/:workspaceId/messages'})",
    "POST",
    "api",
    "live",
  ],
  [
    "destructured API method",
    "APIClient.post({route:'chat/:workspaceId/messages'})",
    "const {post:send} = APIClient; send({route:'chat/:workspaceId/messages'})",
    "POST",
    "api",
    "live",
  ],
  [
    "API receiver",
    "APIClient.post({route:'chat/:workspaceId/messages'})",
    "const api = APIClient; api.post({route:'chat/:workspaceId/messages'})",
    "POST",
    "api",
    "live",
  ],
  [
    "channel receiver",
    "AvaSupabase.db().channel('x')",
    "const client = AvaSupabase.db(); client.channel('x')",
    "channel",
    "supabase",
    "live",
  ],
  [
    "channel reference",
    "AvaSupabase.db().channel('x')",
    "const channel = AvaSupabase.db().channel; channel('x')",
    "channel",
    "supabase",
    "live",
  ],
  [
    "local storage reference",
    "window.localStorage.setItem('x','y')",
    "const set = window.localStorage.setItem; set('x','y')",
    "setItem",
    "dexie",
    "local",
  ],
  [
    "destructured local storage",
    "window.localStorage.setItem('x','y')",
    "const {localStorage:store} = window; store.setItem('x','y')",
    "setItem",
    "dexie",
    "local",
  ],
  [
    "session storage",
    "window.sessionStorage.setItem('x','y')",
    "const store = window.sessionStorage; store.setItem('x','y')",
    "setItem",
    "dexie",
    "local",
  ],
  [
    "session storage reference",
    "window.sessionStorage.setItem('x','y')",
    "const set = window.sessionStorage.setItem; set('x','y')",
    "setItem",
    "dexie",
    "local",
  ],
  [
    "indexed DB",
    "window.indexedDB.open('db')",
    "const store = window.indexedDB; store.open('db')",
    "open",
    "dexie",
    "local",
  ],
  [
    "destructured indexed DB",
    "window.indexedDB.open('db')",
    "const {indexedDB:store} = window; store.open('db')",
    "open",
    "dexie",
    "local",
  ],
  [
    "nested auth",
    "AvaSupabase.db().auth.getUser()",
    "const {auth:{getUser:read}} = AvaSupabase.db(); read()",
    "getUser",
    "supabase",
    "live",
  ],
  [
    "storage move",
    "AvaSupabase.db().storage.from('docs').move('x','y')",
    "const bucket = AvaSupabase.db().storage.from('docs'); bucket.move('x','y')",
    "move",
    "storage",
    "live",
  ],
] as const;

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

  it.each(CASES)(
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

  it("keeps both gates green after reindenting the real Dexie relation cache", () => {
    const file =
      "src/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache.ts";
    const source = readFileSync(join(CoverageFixtures.ROOT, file), "utf8");
    const baseline = inventory(CoverageFixtures.create({ [file]: source }));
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
