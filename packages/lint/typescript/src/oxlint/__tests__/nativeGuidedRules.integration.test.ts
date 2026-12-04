import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createClassDeclarationFixtures,
  createCollectionLoopFixtures,
} from "./nativeGuidedRules.fixtures";
import type { GuidedFixture } from "./nativeGuidedRules.fixtures";

type OxlintJsonOutput = {
  diagnostics: ReadonlyArray<{ code: string; filename: string }>;
  number_of_files: number;
};

const ROOT: string = resolve(import.meta.dirname, "../../../../../..");
const OXLINT_BINARY: string = join(ROOT, "node_modules/.bin/oxlint");
const DEFAULT_EXPORT_SOURCE = "const value = 1;\n\nexport default value;\n";
const MISSING_ASSERTION_TEST = [
  'import { it } from "vitest";',
  "",
  'it("runs", () => {',
  '  console.log("ran");',
  "});",
  "",
].join("\n");

function _buildLinesSource(lineCount: number): string {
  return Array.from({ length: lineCount }, (_unused, index) => {
    return `console.log(${index});`;
  })
    .join("\n")
    .concat("\n");
}

function _buildHelperTestSource(helperName: string): string {
  return [
    'import { it } from "vitest";',
    "",
    `function ${helperName}(): void {`,
    '  console.log("checked");',
    "}",
    "",
    'it("runs", () => {',
    `  ${helperName}();`,
    "});",
    "",
  ].join("\n");
}

/** Builds a helper spanning `lineCount` counted lines, then calls it. */
function _buildFunctionSource(lineCount: number): string {
  return [
    "function _run(): void {",
    ..._buildLinesSource(lineCount - 2)
      .trimEnd()
      .split("\n"),
    "}",
    "",
    "_run();",
    "",
  ].join("\n");
}

function _buildLongDescribeSource(lineCount: number): string {
  return [
    'import { describe, expect, it } from "vitest";',
    "",
    'describe("case", () => {',
    ..._buildLinesSource(lineCount - 5)
      .trimEnd()
      .split("\n"),
    '  it("runs", () => {',
    "    expect(1).toBe(1);",
    "  });",
    "});",
    "",
  ].join("\n");
}

function _createDefaultExportFixtures(): GuidedFixture[] {
  return [
    "vite.config.ts",
    "vitest.supabase.config.ts",
    "postcss.config.js",
    "eslint/video-theme-restrictions.js",
    "eslint/plugin-restrictions.js",
    "packages/lint/typescript/src/oxlint/index.js",
    "packages/lint/css/src/stylelint/index.js",
    "packages/lint/core/src/__tests__/agentOutputVariants.fixtures.js",
    "tests/e2e/setup/globalSetup.ts",
    "tests/e2e/setup/globalTeardown.ts",
    "shared/emails/FixtureEmail.tsx",
    "plugins/fixture/src/index.tsx",
  ].map((path) => {
    return { path: path, source: DEFAULT_EXPORT_SOURCE, codes: [] };
  });
}

const FIXTURES: readonly GuidedFixture[] = [
  { path: "src/atFileLimit.ts", source: _buildLinesSource(400), codes: [] },
  {
    path: "src/overFileLimit.ts",
    source: _buildLinesSource(401),
    codes: ["eslint(max-lines)"],
  },
  {
    path: "src/overHardFileLimit.ts",
    source: _buildLinesSource(501),
    codes: ["eslint(max-lines)", "eslint-js(max-lines)"],
  },
  {
    path: "src/longFunction.ts",
    source: _buildFunctionSource(46),
    codes: ["avandar(function-length)"],
  },
  { path: "src/shortFunction.ts", source: _buildFunctionSource(45), codes: [] },
  ...createCollectionLoopFixtures(),
  ...createClassDeclarationFixtures(),
  {
    path: "src/longDescribe.test.ts",
    source: _buildLongDescribeSource(60),
    codes: [],
  },
  {
    path: "src/defaultExport.ts",
    source: DEFAULT_EXPORT_SOURCE,
    codes: ["import(no-default-export)"],
  },
  ..._createDefaultExportFixtures(),
  {
    path: "shared/emails/lib/EmailPart.tsx",
    source: DEFAULT_EXPORT_SOURCE,
    codes: ["import(no-default-export)"],
  },
  {
    path: "plugins/fixture/src/Other.tsx",
    source: DEFAULT_EXPORT_SOURCE,
    codes: ["import(no-default-export)"],
  },
  {
    path: "src/declarations.d.ts",
    source: "declare const value: number;\n\nexport default value;\n",
    codes: [],
  },
  {
    path: "src/functionExpression.ts",
    source:
      "const run = function () {\n  return 1;\n};\n\nconsole.log(run());\n",
    codes: ["eslint(func-style)"],
  },
  {
    path: "src/arrowFunction.ts",
    source: "const run = () => {\n  return 1;\n};\n\nconsole.log(run());\n",
    codes: [],
  },
  {
    path: "src/TwoComponents.tsx",
    source: [
      "/** Shows the first line. */",
      "export function First(): React.JSX.Element {",
      "  return <p>first</p>;",
      "}",
      "",
      "/** Shows the first line twice. */",
      "export function Second(): React.JSX.Element {",
      "  return <First />;",
      "}",
      "",
    ].join("\n"),
    codes: ["react(no-multi-comp)"],
  },
  {
    path: "src/OneComponent.tsx",
    source: [
      "/** Shows the only line. */",
      "export function Only(): React.JSX.Element {",
      "  return <p>only</p>;",
      "}",
      "",
    ].join("\n"),
    codes: [],
  },
  {
    path: "src/missingAssertion.test.ts",
    source: MISSING_ASSERTION_TEST,
    codes: ["vitest(expect-expect)"],
  },
  {
    path: "src/expectHelper.test.ts",
    source: _buildHelperTestSource("_expectThing"),
    codes: [],
  },
  {
    path: "src/assertHelper.test.ts",
    source: _buildHelperTestSource("_assertThing"),
    codes: [],
  },
  { path: "src/notATestFile.ts", source: MISSING_ASSERTION_TEST, codes: [] },
  // vitest/expect-expect does not treat Playwright test imports as tests.
  {
    path: "tests/e2e/missingAssertion.spec.ts",
    source: [
      'import { test } from "./fixtures/e2e.fixture";',
      "",
      'test("opens", async ({ page }) => {',
      '  await page.goto("/home");',
      "});",
      "",
    ].join("\n"),
    codes: [],
  },
  {
    path: "tests/e2e/assertion.spec.ts",
    source: [
      'import { expect, test } from "@playwright/test";',
      "",
      'test("opens", async ({ page }) => {',
      "  await expect(page).toHaveURL(/home/);",
      "});",
      "",
    ].join("\n"),
    codes: [],
  },
  {
    path: "tests/e2e/fixtureAssertion.spec.ts",
    source: [
      'import { expect, test } from "./fixtures/e2e.fixture";',
      "",
      'test("opens", async ({ page }) => {',
      "  await expect(page).toHaveURL(/home/);",
      "});",
      "",
    ].join("\n"),
    codes: [],
  },
  {
    path: "src/explicitAny.ts",
    source: "const value: any = 1;\n\nconsole.log(value);\n",
    codes: ["typescript(no-explicit-any)"],
  },
  {
    path: "src/unknownValue.ts",
    source: "const value: unknown = 1;\n\nconsole.log(value);\n",
    codes: [],
  },
  {
    path: "src/missingReturnType.ts",
    source: [
      "/** Reads a value. */",
      "export function read(value: string) {",
      "  return value;",
      "}",
      "",
    ].join("\n"),
    codes: ["typescript(explicit-module-boundary-types)"],
  },
  {
    path: "src/explicitReturnType.ts",
    source: [
      "/** Reads a value. */",
      "export function read(value: string): string {",
      "  return value;",
      "}",
      "",
    ].join("\n"),
    codes: [],
  },
];

function _resolvePluginSpecifier(plugin: unknown): unknown {
  if (
    typeof plugin === "object" &&
    plugin !== null &&
    "specifier" in plugin &&
    typeof plugin.specifier === "string" &&
    plugin.specifier.startsWith(".")
  ) {
    return { ...plugin, specifier: resolve(ROOT, plugin.specifier) };
  }
  return plugin;
}

/**
 * Copies the root configuration into the fixture directory so its override
 * paths match fixtures at the same relative paths, with local plugin
 * specifiers resolved against the repository root.
 */
function _writeDerivedConfig(directory: string): void {
  const { $schema: _schema, ...config } = JSON.parse(
    readFileSync(join(ROOT, ".oxlintrc.json"), "utf8"),
  ) as Record<string, unknown> & { jsPlugins: unknown[] };
  writeFileSync(
    join(directory, ".oxlintrc.json"),
    JSON.stringify({
      ...config,
      jsPlugins: config.jsPlugins.map(_resolvePluginSpecifier),
    }),
  );
}

function _writeFixtures(directory: string): void {
  writeFileSync(
    join(directory, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: { strict: true, jsx: "preserve", noEmit: true },
      include: ["**/*"],
    }),
  );
  FIXTURES.forEach((fixture) => {
    const path = join(directory, fixture.path);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, fixture.source);
  });
}

/** Runs oxlint over every fixture and fails unless each one was linted. */
function _runOxlint({
  directory,
  args,
}: Readonly<{
  directory: string;
  args: readonly string[];
}>): OxlintJsonOutput {
  const result = spawnSync(
    OXLINT_BINARY,
    ["--config", ".oxlintrc.json", "--format", "json", ...args, "."],
    { cwd: directory, encoding: "utf8" },
  );
  expect(result.error, result.stderr).toBeUndefined();
  expect(result.stderr).toBe("");
  const output = JSON.parse(result.stdout) as OxlintJsonOutput;
  expect(output.number_of_files).toBe(FIXTURES.length);
  return output;
}

function _getCodesByPath({
  diagnostics,
}: OxlintJsonOutput): Map<string, string[]> {
  return diagnostics.reduce((codesByPath, diagnostic) => {
    const codes = codesByPath.get(diagnostic.filename) ?? [];
    return codesByPath.set(diagnostic.filename, [...codes, diagnostic.code]);
  }, new Map<string, string[]>());
}

let directory: string = "";
let fixtureDirectory: string = "";
let codesByPath: Map<string, string[]> = new Map();
let sourcesAfterFix: Map<string, string> = new Map();

beforeAll(() => {
  directory = mkdtempSync(join(tmpdir(), "native-guided-rules-"));
  symlinkSync(join(ROOT, "node_modules"), join(directory, "node_modules"));
  fixtureDirectory = join(directory, "fixtures");
  mkdirSync(fixtureDirectory);
  _writeDerivedConfig(fixtureDirectory);
  _writeFixtures(fixtureDirectory);
  codesByPath = _getCodesByPath(
    _runOxlint({ directory: fixtureDirectory, args: [] }),
  );
  _runOxlint({
    directory: fixtureDirectory,
    args: ["--fix", "--fix-suggestions", "--fix-dangerously"],
  });
  sourcesAfterFix = new Map(
    FIXTURES.map((fixture) => {
      return [
        fixture.path,
        readFileSync(join(fixtureDirectory, fixture.path), "utf8"),
      ];
    }),
  );
});

afterAll(() => {
  if (directory) {
    rmSync(directory, { recursive: true, force: true });
  }
});

/** Built-in guided rules under the root configuration. */
describe("native guided rules", () => {
  it.each(FIXTURES)("reports exactly $codes in $path", (fixture) => {
    expect([...(codesByPath.get(fixture.path) ?? [])].sort()).toEqual(
      [...fixture.codes].sort(),
    );
  });
  it.each(FIXTURES)("offers no fix for $path", (fixture) => {
    expect(sourcesAfterFix.get(fixture.path)).toBe(fixture.source);
  });
});
