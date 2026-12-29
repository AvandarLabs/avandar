import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { beforeAll, expect } from "vitest";
import { runProcess } from "../__tests__/runProcess";

/** One Oxlint JSON diagnostic for a comment convention. */
type CommentDiagnostic = {
  readonly code: string;
  readonly message: string;
  readonly labels: ReadonlyArray<{ readonly span: { readonly line: number } }>;
};

/**
 * One source a comment rule is tested against, linted as `filename`
 * (`sample.ts` by default). Use `filename` when a case depends on the file
 * type or name, for example a `.jsx` source or a file named after its export.
 */
export type CommentCase = { source: string; filename?: string };

type CaseResult = {
  diagnostics: CommentDiagnostic[];
  sourceAfterFix: string;
};

const ROOT: string = resolve(import.meta.dirname, "../../../../../..");

function _getCaseKey({
  source,
  filename = "sample.ts",
}: Readonly<CommentCase>): string {
  return `${filename}\u0000${source}`;
}

/**
 * Writes the rule's configuration and each distinct case in a directory of
 * its own, so every case keeps its file name. Returns each case's path,
 * relative to `directory`, by case key.
 */
function _writeCases({
  directory,
  ruleName,
  cases,
}: Readonly<{
  directory: string;
  ruleName: string;
  cases: readonly CommentCase[];
}>): Map<string, string> {
  writeFileSync(
    join(directory, ".oxlintrc.json"),
    JSON.stringify({
      categories: { correctness: "off" },
      jsPlugins: [
        {
          name: "avandar",
          specifier: resolve(import.meta.dirname, "../index.js"),
        },
      ],
      rules: { [`avandar/${ruleName}`]: "error" },
    }),
  );
  const casesByKey = new Map(
    cases.map((commentCase) => {
      return [_getCaseKey(commentCase), commentCase];
    }),
  );
  return new Map(
    [...casesByKey].map(([key, { source, filename = "sample.ts" }], index) => {
      const path = `case-${index}/${filename}`;
      mkdirSync(join(directory, `case-${index}`));
      writeFileSync(join(directory, path), source);
      return [key, path];
    }),
  );
}

async function _lintCases(
  options: Readonly<{ ruleName: string; cases: readonly CommentCase[] }>,
): Promise<Map<string, CaseResult>> {
  const directory = mkdtempSync(join(tmpdir(), "comment-rule-"));
  try {
    const pathsByKey = _writeCases({ directory, ...options });
    const oxlintResult = await runProcess({
      command: join(ROOT, "node_modules/.bin/oxlint"),
      args: ["--fix", "--format", "json", "."],
      cwd: directory,
    });
    expect(oxlintResult.error).toBeUndefined();
    expect(oxlintResult.stderr).toBe("");
    expect(oxlintResult.stdout).toMatch(/^\s*\{/);
    const output: {
      diagnostics: ReadonlyArray<
        CommentDiagnostic & { readonly filename: string }
      >;
      number_of_files: number;
    } = JSON.parse(oxlintResult.stdout);
    expect(output.number_of_files).toBe(pathsByKey.size);
    expect(oxlintResult.status).toBe(Number(output.diagnostics.length > 0));
    return new Map(
      [...pathsByKey].map(([key, path]) => {
        return [
          key,
          {
            diagnostics: output.diagnostics.filter((diagnostic) => {
              return diagnostic.filename === path;
            }),
            sourceAfterFix: readFileSync(join(directory, path), "utf8"),
          },
        ];
      }),
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/**
 * Lints every case of one comment rule in a single Oxlint run with fixes
 * applied, before the test file's tests run, and returns a reader for one
 * case's diagnostics. Call it at the top level of a test file with every
 * case its tests read. One run per file pays Oxlint's startup cost once
 * instead of once per case. Keep root rules out of these deliberately
 * minimal fixtures.
 *
 * The reader fails a test whose case the fix changed or was not passed in.
 */
export function lintCommentCases(
  options: Readonly<{ ruleName: string; cases: readonly CommentCase[] }>,
): (commentCase: Readonly<CommentCase>) => CommentDiagnostic[] {
  let resultsByKey: Map<string, CaseResult> = new Map();
  beforeAll(async () => {
    resultsByKey = await _lintCases(options);
  });
  return (commentCase) => {
    const result = resultsByKey.get(_getCaseKey(commentCase));
    if (!result) {
      throw new Error(
        `Pass this case to lintCommentCases: ${JSON.stringify(commentCase)}`,
      );
    }
    expect(result.sourceAfterFix).toBe(commentCase.source);
    return result.diagnostics;
  };
}
