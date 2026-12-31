import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const FIXTURES: string[] = [];

function _create(files: Readonly<Record<string, string>>): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "sync-coverage-")));
  FIXTURES.push(root);
  Object.entries(files).forEach(([file, text]) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  });
  return root;
}

function _importOverrides(): unknown[] {
  const config = JSON.parse(readFileSync(join(ROOT, ".oxlintrc.json"), "utf8"));
  return config.overrides.flatMap(
    (entry: {
      files: string[];
      excludeFiles?: string[];
      rules?: Record<string, unknown>;
    }) => {
      const rule = entry.rules?.["no-restricted-imports"];
      return rule
        ? [
            {
              files: entry.files,
              excludeFiles: entry.excludeFiles,
              rules: { "no-restricted-imports": rule },
            },
          ]
        : [];
    },
  );
}

function _probeRoot(): string {
  return _create({
    ".oxlintrc.json": JSON.stringify({
      rules: { "no-unused-vars": "off" },
      overrides: _importOverrides(),
    }),
    "src/components/Probe.ts": `
import { issueAckToken } from "@/lib/privacy/sessionSecret";
import { registerAck } from "@/lib/privacy/pendingAcks";
import { createClient } from "@supabase/supabase-js";
import Dexie from "dexie";
import { invoke } from "@tauri-apps/api/core";
`,
  });
}

function _probeOutput(root: string): string {
  const result = spawnSync(
    join(ROOT, "node_modules/.bin/oxlint"),
    [
      "--format",
      "json",
      "--config",
      join(root, ".oxlintrc.json"),
      "src/components/Probe.ts",
    ],
    { cwd: root, encoding: "utf8" },
  );
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0 && result.status !== 1) {
    throw new Error(
      `Import probe failed: status ${result.status}, signal ${result.signal}. ${result.stderr}`,
    );
  }
  const output = JSON.parse(result.stdout) as {
    diagnostics: Array<{ message: string; help?: string }>;
  };
  return output.diagnostics
    .map((diagnostic) => {
      return `${diagnostic.message} ${diagnostic.help ?? ""}`;
    })
    .join("\n");
}

function _git({
  root,
  args,
}: {
  root: string;
  args: readonly string[];
}): string {
  return execFileSync("git", [...args], {
    cwd: root,
    encoding: "utf8",
    stdio: "pipe",
  }).trim();
}

function _commit({ root, message }: { root: string; message: string }): string {
  _git({ root, args: ["add", "."] });
  _git({
    root,
    args: [
      "-c",
      "user.name=Coverage fixture",
      "-c",
      "user.email=coverage@example.invalid",
      "commit",
      "-qm",
      message,
    ],
  });
  return _git({ root, args: ["rev-parse", "HEAD"] });
}

/** Isolated sources and repos for coverage checks without running the app. */
export const CoverageFixtures = {
  /** The application source root used by real-inventory assertions. */
  ROOT,
  /** Writes a temporary source tree owned by the current test. */
  create: _create,
  /** Removes all temporary trees after the current test. */
  removeAll: (): void => {
    FIXTURES.splice(0).forEach((path) => {
      rmSync(path, { recursive: true, force: true });
    });
  },
  /** Runs only import restrictions against an isolated feature-source probe. */
  lintImports: (): string => {
    return _probeOutput(_probeRoot());
  },
  /** Runs a local Git command inside a synthetic repository. */
  git: _git,
  /** Records a fixture revision without repository hooks or config. */
  commit: _commit,
  /** Server routes used to resolve typed client paths in synthetic sources. */
  routes: `export const ChatRoutes = defineRoutes("chat", {
    "/:workspaceId/messages": { POST: handler },
    "/:workspaceId/title/:promptId": { POST: handler },
    "/:workspaceId/session-secret": { GET: handler },
  });`,
  /** Named, imported and delegated factory forms, including nested decoys. */
  factoryFiles: {
    "src/clients/Rows.ts": `import { makeQueries as queries } from "./queries";
function makeWrites(config) {
  const context = { helper: config.client };
  const nested = () => ({ alsoNotAnOperation: true });
  return { save: () => context.helper(), remove: wrap(config) };
}
export const Rows = createRdbCrudClient({ tableName: "rows",
  queries: (config) => queries({ ...config, client: clientCrud }),
  mutations: makeWrites,
});`,
    "src/clients/queries.ts": `function makeReturnedQueries(config) {
  return { getRows: wrap(config), getIds: () => ({ notAnOperation: true }) };
}
export function makeQueries(config) { return makeReturnedQueries({ logger: config.logger }); }`,
  },
};
