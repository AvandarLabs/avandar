/** Transport identity follows supported local bindings and semantic syntax. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { BINDING_CASES } from "$/sync/__tests__/CoverageBindingCases.ts";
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
