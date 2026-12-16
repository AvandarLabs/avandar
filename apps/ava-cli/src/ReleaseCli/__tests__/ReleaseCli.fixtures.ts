import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ReleaseCli } from "@ava-cli/ReleaseCli/ReleaseCli";
import { noop } from "@avandar/utils";
import { vi } from "vitest";
import type { ReleaseOptions } from "@ava-cli/ReleaseCli/runRelease/runRelease";

/** Run a Git command in the given directory and return trimmed stdout. */
export function runGit(
  options: Readonly<{ cwd: string; args: readonly string[] }>,
): string {
  return execFileSync("git", [...options.args], {
    cwd: options.cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

/** Write `package.json` and commit it in a fixture repository. */
export function commitPackage(
  options: Readonly<{ repoRoot: string; contents: string }>,
): void {
  writeFileSync(join(options.repoRoot, "package.json"), options.contents);
  runGit({ cwd: options.repoRoot, args: ["add", "."] });
  runGit({
    cwd: options.repoRoot,
    args: [
      "-c",
      "user.name=Ava CLI Test",
      "-c",
      "user.email=ava-cli@example.test",
      "-c",
      "core.hooksPath=/dev/null",
      "-c",
      "commit.gpgSign=false",
      "commit",
      "-m",
      "Set fixture version",
    ],
  });
}

/** Create a non-bare origin repository and a local checkout clone. */
export function createRepos(directory: string): {
  origin: string;
  repoRoot: string;
} {
  const origin = join(directory, "origin");
  const repoRoot = join(directory, "checkout");
  mkdirSync(join(origin, "apps/ava-cli"), { recursive: true });
  writeFileSync(join(origin, "pnpm-workspace.yaml"), "packages: []\n");
  writeFileSync(join(origin, "apps/ava-cli/package.json"), "{}\n");
  runGit({ cwd: origin, args: ["init", "--initial-branch=main"] });
  commitPackage({ repoRoot: origin, contents: '{"version":"0.12.0"}\n' });
  runGit({ cwd: directory, args: ["clone", origin, repoRoot] });
  runGit({ cwd: repoRoot, args: ["switch", "-c", "feat/local-work"] });
  commitPackage({ repoRoot: origin, contents: '{"version":"0.13.2"}\n' });
  return { origin, repoRoot };
}

/** Everything Acclimate wrote to `process.stderr` since the last capture. */
const stderrChunks: string[] = [];

/** Start collecting what Acclimate writes to `process.stderr`. */
export function captureStderr(): void {
  stderrChunks.length = 0;
  vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
    stderrChunks.push(String(chunk));
    return true;
  });
}

/**
 * Everything `ava release` printed: one `console.log` call per line, then
 * whatever Acclimate wrote to `process.stderr`.
 */
export function getStdoutText(): string {
  return [
    ...vi.mocked(console.log).mock.calls.map((call) => {
      return call.map(String).join(" ");
    }),
    ...stderrChunks,
  ].join("\n");
}

type InvokeReleaseActionOptions = {
  version?: string;
  nextVersion?: string;
  yes?: boolean;
  dryRun?: boolean;
  skipCiCheck?: boolean;
  skipChangelog?: boolean;
};

/**
 * Invoke `ReleaseCli`'s action with parsed Acclimate options.
 * Acclimate maps `--next` to the `next` property key.
 */
export async function invokeReleaseAction(
  options: Readonly<InvokeReleaseActionOptions>,
): Promise<void> {
  await ReleaseCli.state.action?.({
    version: options.version ?? "0.15.0",
    next: options.nextVersion ?? "0.15.1",
    yes: options.yes ?? false,
    dryRun: options.dryRun ?? false,
    skipCiCheck: options.skipCiCheck ?? false,
    skipChangelog: options.skipChangelog ?? false,
  });
}

/** Every ref in a repository with its SHA, to prove nothing moved. */
export function listRefs(cwd: string): string {
  return runGit({
    cwd,
    args: ["for-each-ref", "--format=%(refname) %(objectname)"],
  });
}

/**
 * Give a test repository its own identity and turn off signing and hooks, so
 * commits and tags work on any machine without touching global config.
 */
export function configureRepo(repoRoot: string): void {
  const settings: Array<[string, string]> = [
    ["user.name", "Ava CLI Test"],
    ["user.email", "ava-cli@example.test"],
    ["commit.gpgSign", "false"],
    ["tag.gpgSign", "false"],
    ["core.hooksPath", "/dev/null"],
  ];
  settings.forEach(([key, value]) => {
    runGit({ cwd: repoRoot, args: ["config", key, value] });
  });
}

/** Commit every change in `repoRoot`, with `package.json` set to `version`. */
export function commitVersion(
  options: Readonly<{ repoRoot: string; version: string; message: string }>,
): void {
  const { repoRoot, version, message } = options;
  writeFileSync(
    join(repoRoot, "package.json"),
    `${JSON.stringify({ name: "fixture", version }, null, 2)}\n`,
  );
  runGit({ cwd: repoRoot, args: ["add", "."] });
  runGit({ cwd: repoRoot, args: ["commit", "-m", message] });
}

/**
 * Tags named like every release branch, all on `main` before the release, so
 * a bare branch name in any push or lookup would hit the wrong commit.
 */
export const BRANCH_NAMED_TAGS = ["main", "alpha", "alpha-dev", "develop"];

/**
 * Isolate the real releases from the machine they run on: no global or system
 * git config, and npm (which `pnpm version` runs) writes its logs under
 * `directory` and skips its registry update check. Undone by
 * `vi.unstubAllEnvs`.
 */
export function isolateFromUserConfig(directory: string): void {
  vi.stubEnv("GIT_CONFIG_GLOBAL", "/dev/null");
  vi.stubEnv("GIT_CONFIG_NOSYSTEM", "1");
  vi.stubEnv("npm_config_update_notifier", "false");
  vi.stubEnv("npm_config_logs_dir", join(directory, "npm-logs"));
}

function _pushLineBranches(seed: string): void {
  runGit({ cwd: seed, args: ["switch", "-c", "develop"] });
  writeFileSync(join(seed, "develop.txt"), "develop work\n");
  commitVersion({
    repoRoot: seed,
    version: "0.14.2-dev",
    message: "Develop work",
  });
  runGit({ cwd: seed, args: ["switch", "-c", "alpha-dev", "main"] });
  writeFileSync(join(seed, "alpha.txt"), "alpha work\n");
  commitVersion({
    repoRoot: seed,
    version: "0.15.0-alpha-dev",
    message: "Alpha work",
  });
  BRANCH_NAMED_TAGS.forEach((tag) => {
    runGit({ cwd: seed, args: ["tag", tag, "main"] });
  });
  runGit({
    cwd: seed,
    args: [
      "push",
      "origin",
      "refs/heads/develop:refs/heads/develop",
      "refs/heads/alpha-dev:refs/heads/alpha-dev",
      "refs/heads/main:refs/heads/alpha",
      ...BRANCH_NAMED_TAGS.map((tag) => {
        return `refs/tags/${tag}`;
      }),
    ],
  });
}

/**
 * A bare origin holding the release branches, and a configured clone of it to
 * release from. The origin is bare so a release can push to any branch.
 */
export function createReleaseRepos(directory: string): {
  origin: string;
  checkout: string;
} {
  const origin = join(directory, "origin.git");
  const seed = join(directory, "seed");
  const checkout = join(directory, "checkout");
  runGit({
    cwd: directory,
    args: ["init", "--bare", "--initial-branch=main", origin],
  });
  mkdirSync(join(seed, "apps/ava-cli"), { recursive: true });
  runGit({ cwd: directory, args: ["init", "--initial-branch=main", seed] });
  configureRepo(seed);
  writeFileSync(join(seed, "pnpm-workspace.yaml"), "packages: []\n");
  writeFileSync(join(seed, "apps/ava-cli/package.json"), "{}\n");
  commitVersion({ repoRoot: seed, version: "0.14.1", message: "Initial" });
  runGit({ cwd: seed, args: ["remote", "add", "origin", origin] });
  runGit({
    cwd: seed,
    args: ["push", "origin", "refs/heads/main:refs/heads/main"],
  });
  _pushLineBranches(seed);
  runGit({ cwd: directory, args: ["clone", origin, checkout] });
  configureRepo(checkout);
  return { origin, checkout };
}

/** Every branch tip in `repoRoot`, keyed by branch name. */
export function readBranchTips(repoRoot: string): Record<string, string> {
  const output = runGit({
    cwd: repoRoot,
    args: [
      "for-each-ref",
      "--format=%(refname:lstrip=2) %(objectname)",
      "refs/heads",
    ],
  });
  return Object.fromEntries(
    output.split("\n").map((row) => {
      return row.split(" ");
    }),
  );
}

/** The `version` in package.json at `revision`. */
export function readPackageVersion(
  options: Readonly<{ repoRoot: string; revision: string }>,
): string {
  const contents = runGit({
    cwd: options.repoRoot,
    args: ["show", `${options.revision}:package.json`],
  });
  return (JSON.parse(contents) as { version: string }).version;
}

/**
 * Fresh repositories under `directory` with `sourceBranch` checked out, and
 * `ava release` pointed at the checkout with its output silenced.
 */
export function checkOutFreshSourceBranch(
  options: Readonly<{ directory: string; sourceBranch: string }>,
): { origin: string; checkout: string } {
  const { directory, sourceBranch } = options;
  const { origin, checkout } = createReleaseRepos(directory);
  runGit({
    cwd: checkout,
    args: ["switch", "-c", sourceBranch, "--track", `origin/${sourceBranch}`],
  });
  vi.spyOn(process, "cwd").mockReturnValue(checkout);
  vi.spyOn(console, "log").mockImplementation(noop);
  captureStderr();
  vi.spyOn(console, "error").mockImplementation(noop);
  return { origin, checkout };
}

/** One line's release in the end-to-end tests, and what it must produce. */
export type EndToEndReleaseCase = {
  /** The branch released from, and the one checked out. */
  sourceBranch: string;
  /** The branch the release publishes to. */
  targetBranch: string;
  /** The retired line's branches, which the release must not touch. */
  retiredLineBranches: string[];
  version: string;
  nextVersion: string;
  /** package.json on the target branch after the release. */
  releaseVersion: string;
  releaseTag: string;
  /** The tag the retired line would have used, which must not appear. */
  retiredLineTag: string;
  /** package.json on the source branch after the release. */
  nextDevVersion: string;
};

/** End-to-end release cases covered by the real git repository tests. */
export const END_TO_END_RELEASE_CASES: readonly EndToEndReleaseCase[] = [
  {
    sourceBranch: "develop",
    targetBranch: "main",
    retiredLineBranches: ["alpha", "alpha-dev"],
    version: "0.14.2",
    nextVersion: "0.14.3",
    releaseVersion: "0.14.2",
    releaseTag: "v0.14.2",
    retiredLineTag: "v0.14.2-alpha",
    nextDevVersion: "0.14.3-dev",
  },
];

/** The run URL the mocked CI check reports, which the CI warning names. */
export const CI_RUN_URL =
  "https://github.com/AvandarLabs/avandar/actions/runs/7";

/** What `ava release` hands `runRelease` when only `overrides` were passed. */
export function createReleaseOptions(
  overrides: Readonly<Partial<ReleaseOptions>>,
): ReleaseOptions {
  return {
    version: undefined,
    nextVersion: undefined,
    yes: false,
    dryRun: false,
    skipCiCheck: false,
    skipChangelog: false,
    ...overrides,
  };
}
