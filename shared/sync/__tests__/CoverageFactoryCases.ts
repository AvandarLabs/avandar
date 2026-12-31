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
