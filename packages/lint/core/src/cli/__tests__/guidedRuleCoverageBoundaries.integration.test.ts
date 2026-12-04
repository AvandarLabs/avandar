import { writeFileSync } from "node:fs";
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
    "named",
    'import { expect, test } from "@playwright/test";\n\ntest("shows the title", async ({ page }) => {\n  await expect(page).toHaveTitle("Home");\n});\n',
  ],
  [
    "namespace",
    'import * as playwright from "@playwright/test";\n\nplaywright.test("shows the title", async ({ page }) => {\n  await playwright.expect(page).toHaveTitle("Home");\n});\n',
  ],
  [
    "aliased fixture",
    'import { expect, test as e2e } from "./fixtures/e2e.fixture";\n\ne2e("shows the title", async ({ page }) => {\n  await expect(page).toHaveTitle("Home");\n});\n',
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
      "imports Playwright or an e2e fixture",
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
  ["max-lines", 550, "soft-line-limit", "hard-line-limit"],
  ["max-lines", 300, "soft-line-limit", "hard-line-limit"],
  ["eslint-js/max-lines", 600, "hard-line-limit", "soft-line-limit"],
  ["eslint-js/max-lines", 450, "hard-line-limit", "soft-line-limit"],
])(
  "reports fallback when %s allows %i lines instead of the catalog limit",
  async (ruleName, max, changedCapability, unchangedCapability) => {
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
    expect(
      _getStates({
        report,
        ruleId: LINE_LIMIT_RULE,
        capability: changedCapability,
      }),
    ).toEqual(["fallback"]);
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
      "This file already has a default export (or mentions one in text), so no default-export witness can be added; review default exports here by hand.",
    );
    expect(
      _getStates({ report, ruleId: "avlint-ts-001", capability: "if-body" }),
    ).toEqual(["enforced"]);
  },
);
