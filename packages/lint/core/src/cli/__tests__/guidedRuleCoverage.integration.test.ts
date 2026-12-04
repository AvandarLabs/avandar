import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, it } from "vitest";
import { runCli } from "../cliHelpers";
import { createSourceRepository } from "./SourceFixerTestHelpers";
import type { CoverageReport } from "../coverageHelpers";

/** A guided capability: catalog ID, capability and configured rule name. */
type GuidedCapability = readonly [string, string, string];

/** Capabilities every plain TS and JS module proves under the root config. */
const MODULE_CAPABILITIES: readonly GuidedCapability[] = [
  ["avlint-common-006", "long-functions", "avandar/function-length"],
  ["avlint-common-007", "soft-line-limit", "max-lines"],
  ["avlint-common-007", "hard-line-limit", "eslint-js/max-lines"],
  ["avlint-common-008", "vague-bindings", "avandar/identifier-names"],
  ["avlint-common-009", "collection-loops", "avandar/collection-loops"],
  ["avlint-ts-020", "default-exports", "import/no-default-export"],
  ["avlint-ts-021", "handle-prefixed-declarations", "avandar/handler-names"],
  ["avlint-ts-023", "function-expression-bindings", "func-style"],
  ["avlint-ts-041", "unconstrained-classes", "avandar/class-declarations"],
];
/** Capabilities only TypeScript modules prove under the root config. */
const TYPESCRIPT_CAPABILITIES: readonly GuidedCapability[] = [
  ["avlint-ts-024", "object-interfaces", "avandar/object-type-style"],
  ["avlint-ts-025", "explicit-any", "typescript/no-explicit-any"],
  [
    "avlint-ts-030",
    "missing-boundary-return-types",
    "typescript/explicit-module-boundary-types",
  ],
];
const COMPONENT_CAPABILITY: GuidedCapability = [
  "avlint-ts-033",
  "multiple-components",
  "react/no-multi-comp",
];
const TEST_CAPABILITY: GuidedCapability = [
  "avlint-common-010",
  "assertion-free-tests",
  "vitest/expect-expect",
];
const VITEST_SOURCE: string = [
  'import { expect, it } from "vitest";',
  "",
  'it("adds two numbers", () => {',
  "  expect(1 + 1).toBe(2);",
  "});",
  "",
].join("\n");
const PLAYWRIGHT_SOURCE: string = [
  'import { expect, test } from "@playwright/test";',
  "",
  'test("shows the home title", async ({ page }) => {',
  '  await expect(page).toHaveTitle("Home");',
  "});",
  "",
].join("\n");

function _writeSource({
  directory,
  path,
  source,
}: Readonly<{ directory: string; path: string; source: string }>): void {
  mkdirSync(dirname(join(directory, path)), { recursive: true });
  writeFileSync(join(directory, path), source);
}

function _turnRuleOff({
  directory,
  ruleName,
}: Readonly<{ directory: string; ruleName: string }>): void {
  const path = join(directory, ".oxlintrc.json");
  const config = JSON.parse(readFileSync(path, "utf8"));
  const overrides: Array<{ rules: Record<string, unknown> }> = config.overrides;
  const configuring = overrides.filter((override) => {
    return ruleName in override.rules;
  });
  expect(configuring.length, ruleName).toBeGreaterThan(0);
  configuring.forEach((override) => {
    override.rules[ruleName] = "off";
  });
  writeFileSync(path, JSON.stringify(config));
}

async function _collectCoverage({
  directory,
  path,
}: Readonly<{ directory: string; path: string }>): Promise<CoverageReport> {
  const stdout: string[] = [];
  const code = await runCli({
    args: ["coverage", path, "--format", "json", "--no-prompt"],
    io: {
      cwd: directory,
      stdout: (value) => {
        stdout.push(value);
      },
      stderr: () => {},
    },
  });
  expect(code).toBe(0);
  return JSON.parse(stdout.join(""));
}

function _getStates({
  report,
  ruleId,
  capability,
}: Readonly<{
  report: CoverageReport;
  ruleId: string;
  capability: string;
}>): string[] {
  return report.outcomes
    .filter((outcome) => {
      return outcome.ruleId === ruleId && outcome.capability === capability;
    })
    .map((outcome) => {
      return outcome.state;
    });
}

function _getCapabilityPath(capability: string): string {
  return capability === COMPONENT_CAPABILITY[1]
    ? "src/reviewed.tsx"
    : capability === TEST_CAPABILITY[1]
      ? "src/reviewed.test.ts"
      : "src/reviewed.ts";
}

it("enforces every guided module capability for a TS module", async () => {
  const directory = createSourceRepository("ts");
  const report = await _collectCoverage({
    directory: directory,
    path: "src/reviewed.ts",
  });
  [...MODULE_CAPABILITIES, ...TYPESCRIPT_CAPABILITIES].forEach(
    ([ruleId, capability]) => {
      expect(
        _getStates({ report, ruleId, capability }),
        `${ruleId} ${capability}`,
      ).toEqual(["enforced"]);
    },
  );
  [COMPONENT_CAPABILITY, TEST_CAPABILITY].forEach(([ruleId, capability]) => {
    expect(_getStates({ report, ruleId, capability })).toEqual(["fallback"]);
  });
});

it("enforces JS-capable guided capabilities and skips TS-only rules for a JS module", async () => {
  const directory = createSourceRepository("js");
  const report = await _collectCoverage({
    directory: directory,
    path: "src/reviewed.js",
  });
  MODULE_CAPABILITIES.forEach(([ruleId, capability]) => {
    expect(
      _getStates({ report, ruleId, capability }),
      `${ruleId} ${capability}`,
    ).toEqual(["enforced"]);
  });
  TYPESCRIPT_CAPABILITIES.forEach(([ruleId]) => {
    expect(_getStates({ report, ruleId, capability: "all" })).toEqual([
      "not-applicable",
    ]);
  });
});

it.each(["tsx", "jsx"])(
  "enforces one component per file in a %s file and leaves render helpers to review",
  async (extension) => {
    const directory = createSourceRepository(extension);
    const report = await _collectCoverage({
      directory: directory,
      path: `src/reviewed.${extension}`,
    });
    const [ruleId, capability] = COMPONENT_CAPABILITY;
    expect(_getStates({ report, ruleId, capability })).toEqual(["enforced"]);
    expect(
      _getStates({ report, ruleId, capability: "jsx-render-helpers" }),
    ).toEqual(["fallback"]);
    expect(report.summaries).toContainEqual(
      expect.objectContaining({ ruleId, state: "fallback" }),
    );
  },
);

it.each(["test.ts", "test.js"])(
  "enforces assertion-free Vitest tests in a %s file and leaves tautologies to review",
  async (extension) => {
    const directory = createSourceRepository(extension);
    const path = `src/reviewed.${extension}`;
    _writeSource({ directory, path, source: VITEST_SOURCE });
    const report = await _collectCoverage({ directory, path });
    const [ruleId, capability] = TEST_CAPABILITY;
    expect(_getStates({ report, ruleId, capability })).toEqual(["enforced"]);
    expect(
      _getStates({ report, ruleId, capability: "closed-tautologies" }),
    ).toEqual(["fallback"]);
  },
);

it("keeps assertion-free tests in a Playwright spec in fallback", async () => {
  const directory = createSourceRepository("ts");
  writeFileSync(
    join(directory, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: { strict: true, noEmit: true, module: "preserve" },
      include: ["src", "tests"],
    }),
  );
  const path = "tests/e2e/reviewed.spec.ts";
  _writeSource({ directory, path, source: PLAYWRIGHT_SOURCE });
  const report = await _collectCoverage({ directory, path });
  const [ruleId, capability] = TEST_CAPABILITY;
  expect(_getStates({ report, ruleId, capability })).toEqual(["fallback"]);
  expect(
    report.outcomes.find((outcome) => {
      return outcome.ruleId === ruleId && outcome.capability === capability;
    })?.recovery,
  ).toContain("Playwright spec stays in review");
  expect(
    _getStates({
      report,
      ruleId: "avlint-common-006",
      capability: "long-functions",
    }),
  ).toEqual(["enforced"]);
});

it("keeps generic guided rules in fallback and TS/JS rules not applicable for Python", async () => {
  const directory = createSourceRepository("ts");
  const path = "src/reviewed.py";
  _writeSource({ directory, path, source: "VALUE = 1\n" });
  const report = await _collectCoverage({ directory, path });
  [
    "avlint-common-006",
    "avlint-common-007",
    "avlint-common-008",
    "avlint-common-009",
    "avlint-common-010",
  ].forEach((ruleId) => {
    expect(_getStates({ report, ruleId, capability: "all" })).toEqual([
      "fallback",
    ]);
  });
  ["avlint-ts-020", "avlint-ts-033", "avlint-ts-041"].forEach((ruleId) => {
    expect(_getStates({ report, ruleId, capability: "all" })).toEqual([
      "not-applicable",
    ]);
  });
});

it.each([
  ...MODULE_CAPABILITIES,
  ...TYPESCRIPT_CAPABILITIES,
  COMPONENT_CAPABILITY,
  TEST_CAPABILITY,
])(
  "reports %s %s as fallback when %s is off",
  async (ruleId, capability, ruleName) => {
    const directory = createSourceRepository("ts");
    const path = _getCapabilityPath(capability);
    if (path !== "src/reviewed.ts") {
      _writeSource({
        directory,
        path,
        source: path.endsWith(".test.ts") ? VITEST_SOURCE : "export {};\n",
      });
    }
    _turnRuleOff({ directory, ruleName });
    const report = await _collectCoverage({ directory, path });
    expect(_getStates({ report, ruleId, capability })).toEqual(["fallback"]);
    expect(
      _getStates({ report, ruleId: "avlint-ts-001", capability: "if-body" }),
    ).toEqual(["enforced"]);
  },
);

it("keeps the hard line limit in fallback when the source disables it", async () => {
  const directory = createSourceRepository("ts");
  const path = "src/reviewed.ts";
  _writeSource({
    directory,
    path,
    source:
      "/* oxlint-disable eslint-js/max-lines -- One generated table */\nexport {};\n",
  });
  const report = await _collectCoverage({ directory, path });
  expect(
    _getStates({
      report,
      ruleId: "avlint-common-007",
      capability: "hard-line-limit",
    }),
  ).toEqual(["fallback"]);
  expect(
    _getStates({
      report,
      ruleId: "avlint-common-006",
      capability: "long-functions",
    }),
  ).toEqual(["enforced"]);
});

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
    expect(
      _getStates({
        report,
        ruleId: "avlint-ts-020",
        capability: "default-exports",
      }),
    ).toEqual(["fallback"]);
    expect(
      _getStates({ report, ruleId: "avlint-ts-001", capability: "if-body" }),
    ).toEqual(["enforced"]);
  },
);
