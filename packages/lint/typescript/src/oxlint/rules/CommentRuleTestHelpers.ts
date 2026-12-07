import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect } from "vitest";

/** One Oxlint JSON diagnostic for a comment convention. */
type CommentDiagnostic = {
  readonly code: string;
  readonly message: string;
  readonly labels: ReadonlyArray<{ readonly span: { readonly line: number } }>;
};

const ROOT: string = resolve(import.meta.dirname, "../../../../../..");

/**
 * Runs one comment rule with Oxlint and verifies that fix mode preserves
 * the source. Keep root rules out of these deliberately minimal fixtures.
 */
export function getCommentDiagnostics({
  ruleName,
  source,
  filename = "sample.ts",
}: Readonly<{
  ruleName: string;
  source: string;
  filename?: string;
}>): readonly CommentDiagnostic[] {
  const directory = mkdtempSync(join(tmpdir(), "comment-rule-"));
  const path = join(directory, filename);
  try {
    writeFileSync(path, source);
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
    const run = spawnSync(
      join(ROOT, "node_modules/.bin/oxlint"),
      ["--fix", "--format", "json", filename],
      { cwd: directory, encoding: "utf8" },
    );
    expect(run.error).toBeUndefined();
    expect(run.stderr).toBe("");
    expect(readFileSync(path, "utf8")).toBe(source);
    expect(run.stdout).toMatch(/^\s*\{/);
    const output: { diagnostics: readonly CommentDiagnostic[] } = JSON.parse(
      run.stdout,
    );
    expect(run.status).toBe(Number(output.diagnostics.length > 0));
    return output.diagnostics;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
