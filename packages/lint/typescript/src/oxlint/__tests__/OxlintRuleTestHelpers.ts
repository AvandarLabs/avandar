import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { beforeAll, expect, it } from "vitest";
import plugin from "../index";
import { runProcess } from "./runProcess";

/**
 * A file linted with one Avandar rule and the reports it must get, each
 * written as `<line>: <message>`.
 */
export type RuleFixture = Readonly<{
  path: string;
  source: string;
  reports: readonly string[];
}>;

/** What one rule reported for every fixture, and each source after `--fix`. */
export type RuleLintResult = {
  reportsByPath: Map<string, string[]>;
  sourcesAfterFix: Map<string, string>;
};

/** Oxlint's JSON report. A parse error's diagnostic has no `code`. */
export type OxlintJsonOutput = {
  diagnostics: Array<{
    code?: string;
    filename: string;
    message: string;
    severity: string;
    labels: Array<{
      span: { line: number; column: number; offset: number; length: number };
    }>;
  }>;
  number_of_files: number;
};

type GuidedPass = { output: OxlintJsonOutput; sources: Map<string, Buffer> };

const ROOT: string = resolve(import.meta.dirname, "../../../../../..");

/**
 * Lints the expected number of files using the directory's `.oxlintrc.json`.
 * Pass `fixArgs` to choose which fixes to apply, or omit it to apply all.
 * Oxlint reports each diagnostic left over after that pass.
 */
export async function runOxlintWithFixes(
  options: Readonly<{
    directory: string;
    fileCount: number;
    fixArgs?: readonly string[];
  }>,
): Promise<OxlintJsonOutput> {
  const result = await runProcess({
    command: join(ROOT, "node_modules/.bin/oxlint"),
    args: [
      "--config",
      ".oxlintrc.json",
      "--format",
      "json",
      ...(options.fixArgs ?? [
        "--fix",
        "--fix-suggestions",
        "--fix-dangerously",
      ]),
      ".",
    ],
    cwd: options.directory,
  });
  expect(result.error, result.stderr).toBeUndefined();
  expect(result.stderr).toBe("");
  const output: OxlintJsonOutput = JSON.parse(result.stdout);
  expect(output.number_of_files).toBe(options.fileCount);
  return output;
}

function _getReportsByPath(
  output: Readonly<OxlintJsonOutput>,
): Map<string, string[]> {
  return output.diagnostics.reduce((reportsByPath, diagnostic) => {
    const line = diagnostic.labels[0]?.span.line ?? 0;
    return reportsByPath.set(diagnostic.filename, [
      ...(reportsByPath.get(diagnostic.filename) ?? []),
      `${line}: ${diagnostic.message}`,
    ]);
  }, new Map<string, string[]>());
}

/**
 * Joins fixture lines into a source that ends with a newline. Use it, for
 * example, to write a rule fixture one line per array entry.
 */
export function makeSourceFromLines(lines: readonly string[]): string {
  return [...lines, ""].join("\n");
}

function _writeFixtures(
  options: Readonly<{
    directory: string;
    ruleName: string;
    fixtures: readonly RuleFixture[];
    ruleOptions?: Readonly<Record<string, unknown>>;
  }>,
): void {
  writeFileSync(
    join(options.directory, ".oxlintrc.json"),
    JSON.stringify({
      jsPlugins: [
        {
          name: "avandar",
          specifier: join(ROOT, "packages/lint/typescript/src/oxlint/index.js"),
        },
      ],
      categories: { correctness: "off" },
      rules: {
        [`avandar/${options.ruleName}`]: options.ruleOptions
          ? ["error", options.ruleOptions]
          : "error",
      },
    }),
  );
  options.fixtures.forEach((fixture) => {
    const path = join(options.directory, fixture.path);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, fixture.source);
  });
}

/**
 * Lints fixtures with the `oxlint` binary, only one rule of the Avandar
 * plugin enabled, with `ruleOptions` when given, and the requested fix
 * flags. Use it to test a rule against Oxlint's own TypeScript parser and
 * scope analysis, which ESLint's default parser cannot read. A parse error
 * or a crash in the rule fails the run.
 *
 * `reportsByPath` holds only the reports oxlint did not fix, so a caller
 * can check `sourcesAfterFix` for the resulting edits.
 */
export async function lintFixturesWithRule(
  options: Readonly<{
    ruleName: string;
    fixtures: readonly RuleFixture[];
    fixArgs?: readonly string[];
    ruleOptions?: Readonly<Record<string, unknown>>;
  }>,
): Promise<RuleLintResult> {
  const directory = mkdtempSync(join(tmpdir(), `${options.ruleName}-`));
  try {
    _writeFixtures({ directory, ...options });
    const output = await runOxlintWithFixes({
      directory,
      fileCount: options.fixtures.length,
      fixArgs: options.fixArgs,
    });
    // A parse error or a rule that throws comes back as a diagnostic without
    // the rule's code, so only the rule's own reports may appear.
    expect(
      output.diagnostics.filter((diagnostic) => {
        return diagnostic.code !== `avandar(${options.ruleName})`;
      }),
    ).toEqual([]);
    return {
      reportsByPath: _getReportsByPath(output),
      sourcesAfterFix: new Map(
        options.fixtures.map((fixture) => {
          return [
            fixture.path,
            readFileSync(join(directory, fixture.path), "utf8"),
          ];
        }),
      ),
    };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function _getGuidedResult({
  passes,
  ruleName,
}: {
  passes: GuidedPass[];
  ruleName: string;
}): RuleLintResult {
  const last = passes.at(-1)!;
  expect(
    last.output.diagnostics.filter((diagnostic) => {
      return diagnostic.code !== `avandar(${ruleName})`;
    }),
  ).toEqual([]);
  return {
    reportsByPath: _getReportsByPath(last.output),
    sourcesAfterFix: new Map(
      [...last.sources].map(([path, bytes]) => {
        return [path, bytes.toString("utf8")];
      }),
    ),
  };
}

/**
 * Registers the shared checks for one rule's fixtures: each fixture gets
 * exactly its expected reports, no fixture changes under `--fix`, and the
 * rule declares no fixer and links its rule page.
 */
export function describeRuleFixtures(
  options: Readonly<{
    ruleName: string;
    pageName: string;
    fixtures: readonly RuleFixture[];
    guidedPasses?: () => Promise<GuidedPass[]>;
  }>,
): void {
  let result: RuleLintResult | undefined;
  beforeAll(async () => {
    if (options.guidedPasses) {
      const passes = await options.guidedPasses();
      result = _getGuidedResult({ passes, ruleName: options.ruleName });
    } else {
      result = await lintFixturesWithRule(options);
    }
  });
  it.each(options.fixtures)(
    "reports exactly the expected lines in $path",
    (fixture) => {
      expect(result?.reportsByPath.get(fixture.path) ?? []).toEqual(
        fixture.reports,
      );
    },
  );
  it.each(options.fixtures)("leaves $path unchanged under --fix", (fixture) => {
    expect(result?.sourcesAfterFix.get(fixture.path)).toBe(fixture.source);
  });
  it("declares neither a fixer nor suggestions", () => {
    const meta = plugin.rules[options.ruleName]?.meta;
    expect(meta?.fixable).toBeUndefined();
    expect(meta?.hasSuggestions).toBeFalsy();
  });
  it("links its rule page", () => {
    expect(plugin.rules[options.ruleName]?.meta?.docs?.url).toBe(
      `https://github.com/AvandarLabs/avandar/blob/develop/packages/lint/docs/rules/${options.pageName}.md`,
    );
  });
}

/**
 * Runs a guided rule's fixtures without fixes and in both fix modes so
 * integration tests can assert diagnostics and unchanged source bytes.
 * Returns one GuidedPass (Oxlint JSON output and post-run file bytes) per pass.
 */
export async function lintGuidedFixtures(
  options: Readonly<{ ruleName: string; fixtures: readonly RuleFixture[] }>,
): Promise<GuidedPass[]> {
  const directory = mkdtempSync(join(tmpdir(), `${options.ruleName}-`));
  try {
    _writeFixtures({ directory, ...options });
    const results = [];
    for (const fixArgs of [[], ["--fix"], undefined]) {
      const output = await runOxlintWithFixes({
        directory,
        fileCount: options.fixtures.length,
        fixArgs,
      });
      const sources = new Map(
        options.fixtures.map((fixture) => {
          return [fixture.path, readFileSync(join(directory, fixture.path))];
        }),
      );
      results.push({ output, sources });
    }
    return results;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
