import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runProcess } from "./runProcess";

const ROOT: string = resolve(import.meta.dirname, "../../../../..");
const DIAGNOSTIC_COUNT: number = 100;

let directory: string = "";

/** One run of `oxlint --format agent` on the repeated fixture. */
type AgentRun = { lines: string[]; status: number | null };

function _buildFixture(reason: string): string {
  return Array.from({ length: DIAGNOSTIC_COUNT }, (_, index) => {
    return [
      `// oxlint-disable-next-line avandar/error-class-suffix${reason}`,
      `export class Denied${index} extends Error {}`,
    ].join("\n");
  }).join("\n");
}

async function _runAgentLint({
  rules,
  source,
}: Readonly<{ rules: string[]; source: string }>): Promise<AgentRun> {
  writeFileSync(
    join(directory, ".oxlintrc.json"),
    JSON.stringify({
      jsPlugins: [
        {
          name: "avandar",
          specifier: join(ROOT, "packages/lint/typescript/src/oxlint/index.js"),
        },
        {
          name: "variant",
          specifier: join(
            import.meta.dirname,
            "agentOutputVariants.fixtures.js",
          ),
        },
      ],
      rules: Object.fromEntries(
        rules.map((rule) => {
          return [rule, "error"];
        }),
      ),
    }),
  );
  mkdirSync(join(directory, "src"), { recursive: true });
  writeFileSync(join(directory, "src/reviewed.ts"), source);
  const result = await runProcess(
    join(ROOT, "node_modules/.bin/oxlint"),
    ["--format", "agent", "src/reviewed.ts"],
    { cwd: directory },
  );
  expect(result.error, result.stderr).toBeUndefined();
  return {
    status: result.status,
    lines: result.stdout.split("\n").filter((line) => {
      return line.startsWith("src/reviewed.ts:");
    }),
  };
}

async function _getVariantOutput(variant: string): Promise<string[]> {
  return (
    await _runAgentLint({
      rules: [`variant/${variant}`],
      source: _buildFixture(""),
    })
  ).lines;
}

beforeAll(() => {
  directory = mkdtempSync(join(tmpdir(), "lint-agent-output-"));
});

afterAll(() => {
  rmSync(directory, { recursive: true, force: true });
});

/**
 * Oxlint `agent` output contract. The three variants report the same
 * branching repair: a repeated detailed message, a terse message with a
 * repeated rule-page path, and a terse message whose rule metadata owns the
 * path. On 100 diagnostics with Oxlint 1.93.0 they measured 53,644, 26,244,
 * and 22,644 bytes. The agent format never prints metadata URLs, so only the
 * first two expose the rule page, and the terse message with a path is the
 * smallest format that carries every required part.
 */
describe("agent diagnostic output", () => {
  it("selects the terse message with a path as the smallest complete format", async () => {
    // Each variant rewrites the shared fixture config, so run them in order.
    const outputs: Array<{
      variant: string;
      bytes: number;
      isComplete: boolean;
    }> = [];
    for (const variant of ["detailed", "terse-path", "terse-metadata"]) {
      const lines = await _getVariantOutput(variant);
      outputs.push({
        variant,
        bytes: Buffer.byteLength(lines.join("\n")),
        isComplete:
          lines.length === DIAGNOSTIC_COUNT &&
          lines.every((line) => {
            return (
              line.includes("Avandar rule disables need a reason") &&
              line.includes("avandar/error-class-suffix") &&
              line.includes("` -- <why this exception is valid>`") &&
              line.includes("packages/lint/docs/rules/README.md")
            );
          }),
      });
    }
    const [detailed, tersePath, terseMetadata] = outputs;
    expect(
      outputs.map(({ variant, isComplete }) => {
        return { variant, isComplete };
      }),
    ).toEqual([
      { variant: "detailed", isComplete: true },
      { variant: "terse-path", isComplete: true },
      { variant: "terse-metadata", isComplete: false },
    ]);
    expect(tersePath!.bytes).toBeLessThan(detailed!.bytes * 0.6);
    expect(terseMetadata!.bytes).toBeLessThan(tersePath!.bytes);
  }, 30000);

  it("keeps each shipped disable-reason diagnostic on one short line", async () => {
    const run = await _runAgentLint({
      rules: ["avandar/require-disable-reason"],
      source: _buildFixture(""),
    });
    expect(run.status).toBe(1);
    expect(run.lines).toHaveLength(DIAGNOSTIC_COUNT);
    expect(run.lines[0]).toBe(
      "src/reviewed.ts:1:1: error avandar(require-disable-reason): avlint-common-025: Rule disables need a reason. This disable of `avandar/error-class-suffix` gives none. Add ` -- <why this exception is valid>` after the rule names.",
    );
    expect(
      Math.max(
        ...run.lines.map((line) => {
          return Buffer.byteLength(line);
        }),
      ),
    ).toBeLessThanOrEqual(240);
  }, 30000);

  it("reports only the multiline block disable whose reason is dashes only", async () => {
    const run = await _runAgentLint({
      rules: ["avandar/require-disable-reason", "avandar/error-class-suffix"],
      source: [
        "/*",
        "  eslint-disable avandar/error-class-suffix",
        "  -- The class names are",
        "  part of a wire format.",
        "*/",
        "export class Denied extends Error {}",
        "/*",
        "  eslint-enable avandar/error-class-suffix",
        "*/",
        "/*",
        "  eslint-disable avandar/error-class-suffix",
        "  ---",
        "*/",
        "export class Refused extends Error {}",
      ].join("\n"),
    });
    expect(
      run.lines.map((line) => {
        return line.split(": error ")[0];
      }),
    ).toEqual(["src/reviewed.ts:10:1"]);
  }, 30000);

  it("clears every diagnostic once the objective is applied", async () => {
    const run = await _runAgentLint({
      rules: ["avandar/require-disable-reason"],
      source: _buildFixture(" -- The class name is part of a wire format"),
    });
    expect(run).toEqual({ status: 0, lines: [] });
  }, 30000);
});
