/**
 * Behavioral tests verifying staging and production deploy workflows set up
 * Node and stamp edge function build identity immediately before deployment.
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
});
