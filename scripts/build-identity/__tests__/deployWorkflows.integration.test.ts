/**
 * Behavioral tests verifying staging and production deploy workflows set up
 * Node without pnpm caching and stamp edge function build identity immediately
 * before deployment.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");

function _extractMigrateJobSection(workflowSource: string): string {
  const startMatch = /^ {2}migrate:\r?\n/m.exec(workflowSource);
  if (!startMatch) {
    return "";
  }
  const rest = workflowSource.slice(startMatch.index + startMatch[0].length);
  const nextJobMatch = /^ {2}[a-zA-Z0-9_-]+:/m.exec(rest);
  return nextJobMatch ? rest.slice(0, nextJobMatch.index) : rest;
}

/** Returns the job's `actions/setup-node` step, or "" when it has none. */
function _extractSetupNodeStep(jobSection: string): string {
  const steps = jobSection.split(/^ {6}- /m);
  return (
    steps.find((step) => {
      return step.startsWith("uses: actions/setup-node@");
    }) ?? ""
  );
}

describe("deploy workflows", () => {
  it.each([
    ".github/workflows/staging.yaml",
    ".github/workflows/production.yaml",
  ])("sets up Node and stamps before deploy in %s", (workflowPath) => {
    const migrateJob = _extractMigrateJobSection(
      readFileSync(path.join(REPO_ROOT, workflowPath), "utf8"),
    );
    const setupNodeIndex = migrateJob.indexOf("uses: actions/setup-node@v5");
    const nodeVersionIndex = migrateJob.indexOf(
      "node-version: ${{ env.NODE_VERSION }}",
    );
    const stampIndex = migrateJob.indexOf(
      "- run: node scripts/build-identity/stampFunctions.mjs",
    );
    const deployIndex = migrateJob.indexOf("- run: supabase functions deploy");

    expect(migrateJob).not.toBe("");
    expect(migrateJob).not.toContain("pnpm install");
    expect(setupNodeIndex).toBeGreaterThan(-1);
    expect(nodeVersionIndex).toBeGreaterThan(setupNodeIndex);
    expect(stampIndex).toBeGreaterThan(nodeVersionIndex);
    expect(deployIndex).toBeGreaterThan(stampIndex);
    expect(migrateJob.slice(stampIndex, deployIndex).trim()).toBe(
      "- run: node scripts/build-identity/stampFunctions.mjs",
    );
  });

  // `actions/setup-node` runs `pnpm store path` when its cache is on, and it
  // turns the cache on by default because `package.json` declares pnpm in
  // `packageManager`. The migrate job has no pnpm, so the step would fail.
  it.each([
    ".github/workflows/staging.yaml",
    ".github/workflows/production.yaml",
  ])("turns off pnpm caching in the migrate job of %s", (workflowPath) => {
    const setupNodeStep = _extractSetupNodeStep(
      _extractMigrateJobSection(
        readFileSync(path.join(REPO_ROOT, workflowPath), "utf8"),
      ),
    );

    expect(setupNodeStep).toMatch(/^ {10}package-manager-cache: false$/m);
    expect(setupNodeStep).not.toMatch(/^ {10}cache:/m);
  });
});
