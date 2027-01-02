import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import {
  collectGuidedCoverage as _collectCoverage,
  getCapabilityOutcomes as _getOutcomes,
  getCapabilityStates as _getStates,
  writeSource as _writeSource,
} from "./GuidedCoverageTestHelpers";
import { createSourceRepository } from "./SourceFixerTestHelpers";

function _createSpecRepository(source: string): string {
  const directory = createSourceRepository("ts");
  writeFileSync(
    join(directory, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: { strict: true, noEmit: true, module: "preserve" },
      include: ["src", "tests"],
    }),
  );
  _writeSource({ directory, path: "tests/e2e/reviewed.spec.ts", source });
  return directory;
}

it.each([
  [
    "e2e fixture",
    'import { expect, test } from "./fixtures/e2e.fixture";\n\ntest("shows the title", async ({ page }) => {\n  await expect(page).toHaveTitle("Home");\n});\n',
  ],
  [
    "named",
    'import { expect, test } from "@playwright/test";\n\ntest("shows the title", async ({ page }) => {\n  await expect(page).toHaveTitle("Home");\n});\n',
  ],
  [
    "namespace",
    'import * as playwright from "@playwright/test";\n\nplaywright.test("shows the title", async ({ page }) => {\n  await playwright.expect(page).toHaveTitle("Home");\n});\n',
  ],
  [
    "aliased",
    'import { expect, test as e2e } from "@playwright/test";\n\ne2e("shows the title", async ({ page }) => {\n  await expect(page).toHaveTitle("Home");\n});\n',
  ],
  [
    "aliased support",
    'import { expect, test as e2e } from "./support/base";\n\ne2e("shows the title", async ({ page }) => {\n  await expect(page).toHaveTitle("Home");\n});\n',
  ],
  [
    "fixtures directory",
    'import { expect, test } from "../fixtures";\n\ntest("shows the title", async ({ page }) => {\n  await expect(page).toHaveTitle("Home");\n});\n',
  ],
])(
  "keeps assertion-free tests in a Playwright spec with a %s import in fallback",
  async (_shape, source) => {
    const directory = _createSpecRepository(source);
    const report = await _collectCoverage({
      directory,
      path: "tests/e2e/reviewed.spec.ts",
    });
    const options = {
      report,
      ruleId: "avlint-common-010",
      capability: "assertion-free-tests",
    };
    expect(_getStates(options)).toEqual(["fallback"]);
    expect(
      _getStates({ ...options, capability: "closed-tautologies" }),
    ).toEqual(["fallback"]);
    expect(
      _getOutcomes({ ...options, capability: "closed-tautologies" })[0]
        ?.recovery,
    ).toContain("binds `test` or `it` from a module other than Vitest");
    expect(_getOutcomes(options)[0]?.recovery).toContain(
      "binds `test` or `it` from a module other than Vitest",
    );
    expect(
      _getStates({
        report,
        ruleId: "avlint-common-006",
        capability: "long-functions",
      }),
    ).toEqual(["enforced"]);
  },
);

it.each([
  [
    "data from a fixtures module",
    'import { expect, it } from "vitest";\nimport { rows } from "./thing.fixtures";\n\nit("counts the rows", () => {\n  expect(rows).toHaveLength(2);\n});\n',
  ],
  [
    "a renamed Vitest test",
    'import { expect, test as vitestTest } from "vitest";\n\nvitestTest("adds two numbers", () => {\n  expect(1 + 1).toBe(2);\n});\n',
  ],
  [
    "commented data and type-only runner bindings",
    'import { expect, it } from "vitest";\nimport { rows /* test fixture */ } from "./fixtures";\nimport { type /* no value */ test } from "./fixtures";\n',
  ],
  [
    "a commented Vitest alias",
    'import { test /* alias */ as vitestTest } from "vitest";\n',
  ],
  ["a compact Vitest alias", 'import{test as vitestTest}from"vitest";\n'],
  [
    "compact type-only runner declarations and an inline type-only alias",
    'import { it as vitestIt } from "vitest";\nimport type{test}from"./fixtures";\nimport type*as e2e from"@playwright/test";\nimport { type as as it } from "./fixtures";\nimport type e2eType = require("@playwright/test");\nimport rows = require("./data");\n',
  ],
  [
    "an ordinary value binding named type and a Unicode Vitest alias",
    'import { it as prøve } from "vitest";\nimport type from "./data";\nimport data,*as helpers from"./helpers";\n',
  ],
  [
    "ordinary named default and type-only runner imports",
    'import { it } from "vitest";\nimport { default as data, rows } from "./data";\nimport { type default as NodeTest, type test as NodeTestFn } from "node:test";\nimport { type test as EscapedNodeTest } from "node:\\u0074est";\nimport {} from "node:\\u0074est";\n',
  ],
])(
  "enforces both test capabilities in a Vitest file that imports %s",
  async (_shape, source) => {
    const directory = createSourceRepository("ts");
    const path = "src/reviewed.test.ts";
    _writeSource({ directory, path, source });
    const report = await _collectCoverage({ directory, path });
    expect(
      _getStates({
        report,
        ruleId: "avlint-common-010",
        capability: "assertion-free-tests",
      }),
    ).toEqual(["enforced"]);
    expect(
      _getStates({
        report,
        ruleId: "avlint-common-010",
        capability: "closed-tautologies",
      }),
    ).toEqual(["enforced"]);
  },
);

it.each([
  'import { test /* e2e */ as e2e } from "@playwright/test";',
  'import { test /* e2e */ as e2e } from "./fixtures";',
  'import /* runner */ { test /* "alias"; */ as e2e } from /* package */ "./fixtures";',
  'import { test // renamed runner\n as e2e } from "./fixtures";',
  'import { "test" as e2e } from "./fixtures";',
  'import { t\\u0065st as e2e } from "./fixtures";',
  'import { type /* value name */ as test } from "./fixtures";',
  'import * as e2e from "@playwright\\u002ftest";',
  'import{test as e2e}from"@playwright/test"',
  'import*as e2e from"@playwright/test"',
  'import defer*as e2e from"@playwright/test";',
  'import type , { test as e2e } from "./fixtures";',
  'import type ,*as e2e from "@playwright/test";',
  'import{"test"as e2e}from"./fixtures";',
  'import{t\\u{65}st as e2e}from"./fixtures";',
  'import{type as test}from"./fixtures";',
  '// import type ignored\nimport { test as e2e } from "./fixtures";',
  'import"./fixture";import{test as e2e}from"./fixtures";',
  'import test=require("./fixtures");',
  'import e2e = require("@playwright/test");',
  'import runner = require("@jest/globals");',
  "import test = runner.test;",
  'import*as runner from"@jest/globals";',
  'import runner from "jest";',
  'import { default as nodeTest } from "node:test";',
  'import { default as run } from "jest";',
  'import nodeTest from "node:test";',
  'import * as nodeRunner from "node:test";',
  'import runner = require("node:test");',
  'import { describe as suite } from "node:test";',
  'import { expect as jestExpect } from "@jest/globals";',
  'import { default as run } from "node:\\u0074est";',
  'import { rows } from "./\\u0066ixtures";',
])(
  "keeps both test proofs in fallback for a mixed Vitest runner: %s",
  async (runnerImport) => {
    const directory = createSourceRepository("test.ts");
    const path = "src/reviewed.test.ts";
    _writeSource({
      directory,
      path,
      source: `import { it } from "vitest";\n${runnerImport}\n`,
    });
    const report = await _collectCoverage({ directory, path });
    ["assertion-free-tests", "closed-tautologies"].forEach((capability) => {
      const options = { report, ruleId: "avlint-common-010", capability };
      expect(_getStates(options)).toEqual(["fallback"]);
      expect(_getOutcomes(options)[0]?.recovery).toContain(
        "binds `test` or `it` from a module other than Vitest",
      );
    });
    expect(
      _getStates({
        report,
        ruleId: "avlint-common-006",
        capability: "long-functions",
      }),
    ).toEqual(["enforced"]);
  },
);
