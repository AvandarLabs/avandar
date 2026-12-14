import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import {
  collectGuidedCoverage as _collectCoverage,
  getCapabilityOutcomes as _getOutcomes,
  getCapabilityStates as _getStates,
  setConfiguredRule,
  writeSource as _writeSource,
} from "./GuidedCoverageTestHelpers";
import { createSourceRepository } from "./SourceFixerTestHelpers";

const LINE_LIMIT_RULE = "avlint-common-007";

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
])(
  "enforces assertion-free tests in a Vitest file that imports %s",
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
  },
);

it.each([
  ["max-lines", 550, "soft-line-limit", "hard-line-limit", "soft", 400],
  ["max-lines", 300, "soft-line-limit", "hard-line-limit", "soft", 400],
  [
    "eslint-js/max-lines",
    600,
    "hard-line-limit",
    "soft-line-limit",
    "hard",
    500,
  ],
  [
    "eslint-js/max-lines",
    450,
    "hard-line-limit",
    "soft-line-limit",
    "hard",
    500,
  ],
])(
  "reports fallback when %s allows %i lines instead of the catalog limit",
  async (
    ruleName,
    max,
    changedCapability,
    unchangedCapability,
    limitName,
    catalogMax,
  ) => {
    const directory = createSourceRepository("ts");
    setConfiguredRule({
      directory,
      ruleName,
      value: ["error", { max, skipBlankLines: false, skipComments: false }],
    });
    const report = await _collectCoverage({
      directory,
      path: "src/reviewed.ts",
    });
    const changed = {
      report,
      ruleId: LINE_LIMIT_RULE,
      capability: changedCapability,
    };
    expect(_getStates(changed)).toEqual(["fallback"]);
    expect(_getOutcomes(changed)[0]?.recovery).toContain(
      `The configured ${limitName} maximum is not ${catalogMax}`,
    );
    expect(
      _getStates({
        report,
        ruleId: LINE_LIMIT_RULE,
        capability: unchangedCapability,
      }),
    ).toEqual(["enforced"]);
  },
);

// Oxlint disables built-in max-lines under any plugin prefix, but the
// eslint-js plugin rule only by its exact name.
it.each([
  ["max-lines", "fallback", "enforced"],
  ["eslint/max-lines", "fallback", "enforced"],
  ["eslint-js/max-lines", "fallback", "fallback"],
])(
  "matches a source disable of %s to the line limits Oxlint silences",
  async (ruleName, softState, hardState) => {
    const directory = createSourceRepository("ts");
    const path = "src/reviewed.ts";
    _writeSource({
      directory,
      path,
      source: `/* oxlint-disable ${ruleName} -- One generated table */\nexport {};\n`,
    });
    const report = await _collectCoverage({ directory, path });
    expect(
      _getStates({
        report,
        ruleId: LINE_LIMIT_RULE,
        capability: "soft-line-limit",
      }),
    ).toEqual([softState]);
    expect(
      _getStates({
        report,
        ruleId: LINE_LIMIT_RULE,
        capability: "hard-line-limit",
      }),
    ).toEqual([hardState]);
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
  ["js", "export default { name: 'plugin' };\n"],
  ["ts", "const plugin = { name: 'plugin' };\nexport { plugin as default };\n"],
])(
  "keeps default exports in fallback and other proofs enforced when a %s source already has one",
  async (extension, source) => {
    const directory = createSourceRepository(extension);
    const path = `src/reviewed.${extension}`;
    _writeSource({ directory, path, source });
    const report = await _collectCoverage({ directory, path });
    const options = {
      report,
      ruleId: "avlint-ts-020",
      capability: "default-exports",
    };
    expect(_getStates(options)).toEqual(["fallback"]);
    expect(_getOutcomes(options)[0]?.recovery).toBe(
      "Run fallback review for default exports. This file already has a default export, or mentions one in text, so no default-export witness can be added.",
    );
    expect(
      _getStates({ report, ruleId: "avlint-ts-001", capability: "if-body" }),
    ).toEqual(["enforced"]);
  },
);

it.each(["#!/usr/bin/env node\rconst answer = 42;\r", "#!/usr/bin/env node"])(
  "keeps native proof operational for a hashbang in %j",
  async (source) => {
    const directory = createSourceRepository("js");
    const path = "src/reviewed.js";
    _writeSource({ directory, path, source });
    const report = await _collectCoverage({ directory, path });
    expect(
      _getStates({
        report,
        ruleId: "avlint-ts-001",
        capability: "if-body",
      }),
    ).toEqual(["enforced"]);
  },
);

it("does not prove comment width through an arbitrary ignore pattern", async () => {
  const directory = createSourceRepository("ts");
  const configPath = join(directory, ".oxlintrc.json");
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  config.rules["eslint-js/max-len"][1].ignorePattern = "^// TODO";
  writeFileSync(configPath, JSON.stringify(config));
  const report = await _collectCoverage({ directory, path: "src/reviewed.ts" });
  expect(
    _getStates({
      report,
      ruleId: "avlint-common-004",
      capability: "comment-width",
    }),
  ).toEqual(["fallback"]);
});

it.each([
  ["function", "export function reviewed(): number {\n  return 1;\n}\n"],
  ["namespace", "export namespace reviewed {\n  export const total = 1;\n}\n"],
  [
    "default-exported binding",
    "function reviewed(): number {\n  return 1;\n}\nexport default reviewed;\n",
  ],
])(
  "proves helper order when a source exports its file name as a %s",
  async (_shape, source) => {
    const directory = createSourceRepository("ts");
    const path = "src/reviewed.ts";
    _writeSource({ directory, path, source });
    const report = await _collectCoverage({ directory, path });
    expect(
      _getStates({
        report,
        ruleId: "avlint-ts-022",
        capability: "helpers-below-users",
      }),
    ).toEqual(["enforced"]);
  },
);

it.each([
  [
    "a source exports another name but not its file name",
    "src/reviewed.ts",
    "const reviewed = 1;\nexport const total = reviewed + 1;\n",
    "Run fallback review for helper order. This file uses its own name without exporting it, so the witness cannot give the file an entry point, or `avandar/helper-declaration-order` is off for this path.",
  ],
  [
    "a file name is not an identifier",
    "src/reviewed-file.ts",
    "export const total = 1;\n",
    "Run fallback review for helper order. This file's name is not a usable identifier, so no helper-order witness can export it.",
  ],
])(
  "keeps helper order in fallback and other proofs enforced when %s",
  async (_case, path, source, recovery) => {
    const directory = createSourceRepository("ts");
    _writeSource({ directory, path, source });
    const report = await _collectCoverage({ directory, path });
    const options = {
      report,
      ruleId: "avlint-ts-022",
      capability: "helpers-below-users",
    };
    expect(_getStates(options)).toEqual(["fallback"]);
    expect(_getOutcomes(options)[0]?.recovery).toBe(recovery);
    expect(
      _getStates({ report, ruleId: "avlint-ts-001", capability: "if-body" }),
    ).toEqual(["enforced"]);
  },
);
