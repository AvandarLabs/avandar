/** Factory discovery and registration use the same client metadata. */
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CoverageFixtures } from "$/sync/__tests__/CoverageFixtures.ts";
import { inventory } from "$/sync/checkCoverage.ts";
import { CatalogGenerator } from "$/sync/collect.ts";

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
    "names the source file and factory for unsupported imports in %s",
    (source) => {
      const root = _fixture({
        "src/Client.ts": `\n${source}`,
        "shared/Empty.ts": "",
      });
      expect(() => {
        CatalogGenerator.getClientModulesFromRoot(root);
      }).toThrow(/Client\.ts.*createRdbCrudClient/);
    },
  );

  it("rejects a deferred factory during catalog registration", async () => {
    const factory = join(
      CoverageFixtures.ROOT,
      "shared/RdbCrudClient/createRdbCrudClient.ts",
    );
    const root = _fixture({
      "src/Client.ts": `import {createRdbCrudClient as make} from ${JSON.stringify(factory)};
        export const lazy = () => make({tableName:"notes"});`,
      "shared/Empty.ts": "",
    });
    const modules = CatalogGenerator.getClientModulesFromRoot(root);
    await expect(CatalogGenerator.discoverClients({ modules })).rejects.toThrow(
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
    "make({tableName:'notes', get queries() { return getQueries; }})",
    "make({tableName:'notes', get mutations() { return getMutations; }})",
    'make({tableName:"notes", get "queries"() { return getQueries; }})',
    'make({tableName:"notes", get ["queries"]() { return getQueries; }})',
    "make({tableName:'notes', queries: () => ({read}), get parsers() { return parsers; }})",
  ])(
    "reports the source and supported form for unsupported factory metadata in %s",
    (body) => {
      const root = _fixture({ "src/Client.ts": `${NAMED}\n${body}` });
      expect(() => {
        inventory(root);
      }).toThrow(/Client\.ts:2.*(?:inline|named)/);
    },
  );

  it.each([
    ["() => ({read})", ""],
    ["function () { return {read}; }", ""],
    ["getQueries", "function getQueries() { return {read}; }"],
  ])(
    "keeps named operations from a query factory declared as %s",
    (queries, declarations) => {
      const root = _fixture({
        "src/Client.ts": `${NAMED} const TABLE = "notes";
        ${declarations}
        export const client = wrap(make({tableName: TABLE, queries: ${queries}}));`,
        "shared/Types.ts": `import type * as Crud from "${FACTORY}";
        import {type createRdbCrudClient as make} from "${FACTORY}";`,
      });
      expect(CatalogGenerator.getClientModulesFromRoot(root)).toEqual([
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
    },
  );
});

describe("clients and stores of records on this computer", () => {
  afterEach(CoverageFixtures.removeAll);

  const DEXIE = 'import { AvaDexie } from "@/db/dexie/AvaDexie";';
  const STORE_TYPE = 'import type { LocalStore } from "@avandar/sync";';

  it.each([
    `import { createLocalCrudClient } from "@avandar/sync";
      createLocalCrudClient({ modelName: "Note", parsers }, store);`,
    `import { createLocalCrudClient as create } from "@avandar/sync";
      export function createNoteClient(store) {
        return create({ ...SPEC, modelName: "Note" }, store);
      }`,
  ])("registers a client by its factory in %s", (source) => {
    const root = _fixture({ "src/Client.ts": source });

    expect(inventory(root)).toEqual([
      expect.objectContaining({
        method: "crud",
        target: "Note",
        kind: "registered",
        transport: "local",
      }),
    ]);
  });

  it("does not register a function that only shares the factory's name", () => {
    const root = _fixture({
      "src/Client.ts": `import { createLocalCrudClient } from "./other";
        createLocalCrudClient({ modelName: "Note" }, store);`,
    });

    expect(inventory(root)).toEqual([]);
  });

  it.each([
    `export function getStore(): LocalStore {
      return { read: (scope, key) => AvaDexie.DB.Note.get(key) };
    }`,
    `const store: LocalStore = {
      read: (scope, key) => AvaDexie.DB.Note.get(key),
    };`,
  ])("registers storage calls inside a declared store in %s", (source) => {
    const root = _fixture({
      "src/store.ts": `${DEXIE}\n${STORE_TYPE}\n${source}`,
    });

    const kinds = inventory(root).map(({ method, kind }) => {
      return [method, kind];
    });
    expect(kinds).toEqual(
      expect.arrayContaining([
        ["import", "registered"],
        ["get", "registered"],
      ]),
    );
    expect(kinds).toHaveLength(2);
  });

  it("registers browser storage inside a declared store and nowhere else", () => {
    const root = _fixture({
      "src/store.ts": `${STORE_TYPE}
        export function getStore(): LocalStore {
          return { read: async (scope, key) => localStorage.getItem(key) };
        }
        export function peek(key) { return localStorage.getItem(key); }`,
    });

    expect(
      inventory(root).map(({ symbol, kind }) => {
        return [symbol, kind];
      }),
    ).toEqual(
      expect.arrayContaining([
        ["read", "registered"],
        ["peek", "local"],
      ]),
    );
  });

  it.each([
    `${DEXIE} ${STORE_TYPE}
      export function getStore(): LocalStore { return open(AvaDexie.DB); }
      export const count = () => AvaDexie.DB.Note.count();`,
    `${DEXIE} import type { LocalStore } from "./other";
      export function getStore(): LocalStore {
        return { read: (scope, key) => AvaDexie.DB.Note.count() };
      }`,
  ])(
    "still reports database access outside a declared store in %s",
    (source) => {
      const root = _fixture({ "src/store.ts": source });

      expect(inventory(root)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ method: "import", kind: "import" }),
          expect.objectContaining({ method: "count", kind: "local" }),
        ]),
      );
    },
  );

  it.each([
    [
      "@/db/supabase/AvaSupabase",
      `import { AvaSupabase } from "@/db/supabase/AvaSupabase";`,
      "AvaSupabase.DB",
    ],
    [
      "@/clients/APIClient",
      `import { APIClient } from "@/clients/APIClient";`,
      "APIClient.baseUrl",
    ],
  ])(
    "still reports an import of %s that only a declared store uses",
    (module, statement, use) => {
      const root = _fixture({
        "src/store.ts": `${statement} ${STORE_TYPE}
        export function getStore(): LocalStore {
          return { read: async (scope, key) => ${use} };
        }`,
      });

      expect(inventory(root)).toEqual([
        expect.objectContaining({
          method: "import",
          target: module,
          kind: "import",
        }),
      ]);
    },
  );

  it("registers the declaration of a database version", () => {
    const root = _fixture({
      "src/versions.ts": `import { DexieDBVersionManager } from "@avandar/clients";
        export const Versions = DexieDBVersionManager.make()
          .defineVersion({ version: 1, models: {} });`,
    });

    expect(inventory(root)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          method: "defineVersion",
          kind: "registered",
        }),
      ]),
    );
  });
});
