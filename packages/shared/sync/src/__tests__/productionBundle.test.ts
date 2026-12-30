import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const REPO_ROOT = fileURLToPath(new URL("../../../../../", import.meta.url));
const BUNDLE_FILE = /\.(?:js|mjs|cjs|html|css)$/;
const TEST_HOST_MARKER = /caseProjection|__AVANDAR_SYNC_TEST_HOST__/;

test(
  "excludes caseProjection and __AVANDAR_SYNC_TEST_HOST__ from a production Vite build",
  { timeout: 180_000 },
  () => {
    const outDir = mkdtempSync(join(tmpdir(), "avandar-sync-prod-bundle-"));
    try {
      execFileSync(
        "pnpm",
        ["exec", "vite", "build", "--outDir", outDir, "--emptyOutDir"],
        {
          cwd: REPO_ROOT,
          env: {
            ...process.env,
            NODE_ENV: "production",
            VITE_OFFLINE_CHAT_MOCK: "true",
          },
          stdio: "pipe",
          timeout: 170_000,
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

test("loads caseProjection and AvaQueryClient dynamically only inside the test-guarded branch", () => {
  const source = readFileSync(
    join(REPO_ROOT, "src/clients/activity/ActivityEventClient.ts"),
    "utf8",
  );

  expect(source).not.toMatch(
    /^import\s+(?:[^;"']*?\sfrom\s*)?["'][^"']+\/(?:caseProjection|AvaQueryClient)["']/m,
  );
  const projectionReader = source.match(
    /^async function _readProjectedCaseActivityPage\([\s\S]*?^}/m,
  )?.[0];
  expect(projectionReader).toMatch(/import\(["'][^"']+\/caseProjection["']\)/);
  expect(projectionReader).toMatch(/import\(["'][^"']+\/AvaQueryClient["']\)/);
  const guardedCall = source.match(
    /if\s*\(\s*(!import\.meta\.env\.PROD[^{}]+)\)\s*\{\s*const projectedPage = await _readProjectedCaseActivityPage\(params\)/,
  );
  expect(guardedCall?.[1]?.replace(/\s/g, "")).toBe(
    '!import.meta.env.PROD&&(import.meta.env.MODE==="test"||import.meta.env.VITE_OFFLINE_CHAT_MOCK==="true")',
  );
  expect(source.match(/\b_readProjectedCaseActivityPage\(/g)).toHaveLength(2);
});
