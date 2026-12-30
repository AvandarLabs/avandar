import { execFile } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { expect, test } from "vitest";

const REPO_ROOT = fileURLToPath(new URL("../../../../../", import.meta.url));
const BUNDLE_FILE = /\.(?:js|mjs|cjs|html|css)$/;
const TEST_HOST_MARKER = /CaseProjection|__AVANDAR_SYNC_TEST_HOST__/;

test(
  "excludes CaseProjection and __AVANDAR_SYNC_TEST_HOST__ from a production Vite build",
  { timeout: 370_000 },
  async () => {
    const outDir = mkdtempSync(join(tmpdir(), "avandar-sync-prod-bundle-"));
    try {
      // Keep the worker responsive to Vitest RPCs while the build runs.
      await promisify(execFile)(
        "pnpm",
        ["exec", "vite", "build", "--outDir", outDir, "--emptyOutDir"],
        {
          cwd: REPO_ROOT,
          env: {
            ...process.env,
            NODE_ENV: "production",
            VITE_OFFLINE_CHAT_MOCK: "true",
          },
          timeout: 360_000,
          maxBuffer: 8 * 1024 * 1024,
        },
      );
      const matches = readdirSync(outDir, {
        recursive: true,
        withFileTypes: true,
      })
        .filter((entry) => {
          return entry.isFile() && BUNDLE_FILE.test(entry.name);
        })
        .map((entry) => {
          return join(entry.parentPath, entry.name);
        })
        .filter((path) => {
          return TEST_HOST_MARKER.test(readFileSync(path, "utf8"));
        })
        .map((path) => {
          return relative(outDir, path);
        })
        .sort();

      expect(matches).toEqual([]);
    } finally {
      rmSync(outDir, { force: true, recursive: true });
    }
  },
);

test("loads CaseProjection and AvaQueryClient dynamically only inside the test-guarded branch", () => {
  const source = readFileSync(
    join(REPO_ROOT, "src/clients/activity/ActivityEventClient.ts"),
    "utf8",
  );

  expect(source).not.toMatch(
    /^import\s+(?:[^;"']*?\sfrom\s*)?["'][^"']+\/(?:CaseProjection|AvaQueryClient)["']/m,
  );
  const projectionReader = source.match(
    /^async function _readProjectedCaseActivityPage\([\s\S]*?^}/m,
  )?.[0];
  expect(projectionReader).toMatch(/import\(["'][^"']+\/CaseProjection["']\)/);
  expect(projectionReader).toMatch(/import\(["'][^"']+\/AvaQueryClient["']\)/);
  const guardedCall = source.match(
    /if\s*\(\s*(!import\.meta\.env\.PROD[^{}]+)\)\s*\{\s*const projectedPage = await _readProjectedCaseActivityPage\(params\)/,
  );
  expect(guardedCall?.[1]?.replace(/\s/g, "")).toBe(
    '!import.meta.env.PROD&&(import.meta.env.MODE==="test"||import.meta.env.VITE_OFFLINE_CHAT_MOCK==="true")',
  );
  expect(source.match(/\b_readProjectedCaseActivityPage\(/g)).toHaveLength(2);
});
