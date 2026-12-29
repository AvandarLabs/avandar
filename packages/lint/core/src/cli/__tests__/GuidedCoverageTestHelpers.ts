import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect } from "vitest";
import { runCli } from "../cliHelpers";
import type { CoverageReport } from "../coverageHelpers";

/** Vitest source with one asserting test. */
export const VITEST_SOURCE: string = [
  'import { expect, it } from "vitest";',
  "",
  'it("adds two numbers", () => {',
  "  expect(1 + 1).toBe(2);",
  "});",
  "",
].join("\n");

/** Writes a source file, creating its parent directories. */
export function writeSource({
  directory,
  path,
  source,
}: Readonly<{ directory: string; path: string; source: string }>): void {
  mkdirSync(dirname(join(directory, path)), { recursive: true });
  writeFileSync(join(directory, path), source);
}

/** Sets a rule's value in every root config override that configures it. */
export function setConfiguredRule({
  directory,
  ruleName,
  value,
}: Readonly<{ directory: string; ruleName: string; value: unknown }>): void {
  const path = join(directory, ".oxlintrc.json");
  const config = JSON.parse(readFileSync(path, "utf8"));
  const overrides: Array<{ rules: Record<string, unknown> }> = config.overrides;
  const configuring = overrides.filter((override) => {
    return ruleName in override.rules;
  });
  expect(configuring.length, ruleName).toBeGreaterThan(0);
  configuring.forEach((override) => {
    override.rules[ruleName] = value;
  });
  writeFileSync(path, JSON.stringify(config));
}

/** Runs the coverage CLI on one path and returns its JSON report. */
export async function collectGuidedCoverage({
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

/** Returns the outcomes reported for one rule capability. */
export function getCapabilityOutcomes({
  report,
  ruleId,
  capability,
}: Readonly<{
  report: CoverageReport;
  ruleId: string;
  capability: string;
}>): CoverageReport["outcomes"] {
  return report.outcomes.filter((outcome) => {
    return outcome.ruleId === ruleId && outcome.capability === capability;
  });
}

/** Returns the states reported for one rule capability. */
export function getCapabilityStates(
  options: Readonly<{
    report: CoverageReport;
    ruleId: string;
    capability: string;
  }>,
): string[] {
  return getCapabilityOutcomes(options).map((outcome) => {
    return outcome.state;
  });
}
