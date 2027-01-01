import { spawnSync } from "node:child_process";
import {
  lstat,
  mkdtemp,
  realpath,
  rename,
  rm,
  unlink,
  writeFile,
} from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import type { SpawnSyncReturns } from "node:child_process";
import type { Stats } from "node:fs";

const REPORT_NAME = "conversion-report.md";

const REPORT_COLLISION =
  "The report would replace the export. Pass --out with a different folder.";

function _getErrorCode(error: unknown): unknown {
  return error instanceof Error && "code" in error ? error.code : undefined;
}

async function _locateReportFolder(folder: string): Promise<{
  existingFolder: string;
  outputFolder: string;
}> {
  try {
    const realFolder = await realpath(folder);
    return { existingFolder: realFolder, outputFolder: realFolder };
  } catch (error: unknown) {
    const parent = dirname(folder);
    if (_getErrorCode(error) !== "ENOENT" || parent === folder) {
      throw error;
    }
    const { existingFolder, outputFolder } = await _locateReportFolder(parent);
    return {
      existingFolder,
      outputFolder: join(outputFolder, basename(folder)),
    };
  }
}

function _getReportGitEnvironments(): {
  env: NodeJS.ProcessEnv;
  repositoryEnv: NodeJS.ProcessEnv;
} {
  const configOverrides = new Set([
    "GIT_CONFIG_GLOBAL",
    "GIT_CONFIG_SYSTEM",
    "GIT_CONFIG_NOSYSTEM",
  ]);
  const inherited = Object.entries(process.env);
  if (
    inherited.some(([name]) => {
      return (
        name.toUpperCase().startsWith("GIT_CONFIG") &&
        !configOverrides.has(name)
      );
    })
  ) {
    throw new Error(
      "Could not safely assess the Git configuration for the report location.",
    );
  }
  // Keep the caller's selected config files, but not repository, discovery,
  // worktree, or index overrides. Verify that config files do not redirect the
  // destination to a different repository or worktree either.
  const env = Object.fromEntries(
    inherited.filter(([name]) => {
      return (
        !name.toUpperCase().startsWith("GIT_") || configOverrides.has(name)
      );
    }),
  );
  const repositoryEnv = {
    ...env,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_SYSTEM: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
  };
  return { env, repositoryEnv };
}

function _assertUntrackedReport({
  existingFolder,
  reportPath,
}: Readonly<{ existingFolder: string; reportPath: string }>): void {
  const { env, repositoryEnv } = _getReportGitEnvironments();
  const runGit = ({
    args,
    gitEnv,
  }: Readonly<{ args: string[]; gitEnv: NodeJS.ProcessEnv }>) => {
    return spawnSync("git", ["-C", existingFolder, ...args], {
      encoding: "utf8",
      env: gitEnv,
    });
  };
  const repo = runGit({
    args: ["rev-parse", "--is-inside-work-tree"],
    gitEnv: repositoryEnv,
  });
  if (
    (repo.status === 128 && repo.stderr.includes("not a git repository")) ||
    (repo.status === 0 && repo.stdout.trim() === "false")
  ) {
    return;
  }
  if (repo.status !== 0 || repo.stdout.trim() !== "true") {
    throw new Error(
      "Could not check the report location with Git. Check that Git is installed and the folder is accessible.",
    );
  }
  _assertRepositoryIdentity({ runGit, env, repositoryEnv });
  _assertIgnoredPath({ runGit, env, repositoryEnv, reportPath });
}

type ReportGitCheck = {
  runGit: (
    options: Readonly<{
      args: string[];
      gitEnv: NodeJS.ProcessEnv;
    }>,
  ) => SpawnSyncReturns<string>;
  env: NodeJS.ProcessEnv;
  repositoryEnv: NodeJS.ProcessEnv;
};

function _assertRepositoryIdentity({
  runGit,
  env,
  repositoryEnv,
}: Readonly<ReportGitCheck>): void {
  const identityArgs = ["rev-parse", "--show-toplevel", "--absolute-git-dir"];
  const actualIdentity = runGit({ args: identityArgs, gitEnv: repositoryEnv });
  const effectiveIdentity = runGit({ args: identityArgs, gitEnv: env });
  if (
    actualIdentity.status !== 0 ||
    effectiveIdentity.status !== 0 ||
    actualIdentity.stdout !== effectiveIdentity.stdout
  ) {
    throw new Error(
      "Could not safely assess the Git configuration for the report location.",
    );
  }
}

function _assertIgnoredPath({
  runGit,
  env,
  repositoryEnv,
  reportPath,
}: Readonly<ReportGitCheck & { reportPath: string }>): void {
  // Check the real index separately, even if effective config changes how Git
  // interprets ignore rules.
  const tracked = runGit({
    args: ["ls-files", "--error-unmatch", "--", reportPath],
    gitEnv: repositoryEnv,
  });
  if (tracked.status !== 1) {
    throw new Error(
      "Git does not ignore the report location. Pass --out with an ignored folder or a folder outside the repository.",
    );
  }
  const ignored = runGit({
    args: ["check-ignore", "-q", "--", reportPath],
    gitEnv: env,
  });
  if (ignored.status !== 0) {
    throw new Error(
      "Git does not ignore the report location. Pass --out with an ignored folder or a folder outside the repository.",
    );
  }
}

async function _assertReportDestination({
  reportPath,
  input,
}: Readonly<{ reportPath: string; input: Stats }>): Promise<void> {
  const outputFolder = dirname(reportPath);
  if ((await realpath(outputFolder)) !== outputFolder) {
    throw new Error(
      "The report folder changed during conversion. Check the folder and try again.",
    );
  }
  _assertUntrackedReport({ existingFolder: outputFolder, reportPath });
  const output = await lstat(reportPath).catch((error: unknown) => {
    if (_getErrorCode(error) === "ENOENT") {
      return undefined;
    }
    throw error;
  });
  if (output === undefined) {
    return;
  }
  if (input.dev === output.dev && input.ino === output.ino) {
    throw new Error(REPORT_COLLISION);
  }
  if (!output.isFile() || output.nlink !== 1) {
    throw new Error(
      "The report must be a regular file without other links. Pass --out with a different folder.",
    );
  }
}

async function _removeStagedReport({
  stagingFolder,
  stagedReport,
}: Readonly<{
  stagingFolder: string;
  stagedReport: string;
}>): Promise<void> {
  // Keep the ignore rule in place until the sensitive file is gone.
  try {
    await unlink(stagedReport);
  } catch (error: unknown) {
    if (_getErrorCode(error) !== "ENOENT") {
      throw new Error(
        `Could not remove the staged conversion report at ${stagedReport}. Check the folder's permissions before removing it.`,
        { cause: error },
      );
    }
  }
  await rm(stagingFolder, { recursive: true, force: true });
}

async function _writePrivateReport(
  options: Readonly<{
    reportPath: string;
    contents: string;
    input: Stats;
  }>,
): Promise<void> {
  const { reportPath, contents, input } = options;
  await _assertReportDestination({ reportPath, input });
  // Keep the staged report on the same filesystem for an atomic replacement.
  const stagingFolder = await mkdtemp(
    join(dirname(reportPath), ".conversion-report-"),
  );
  const stagedReport = join(stagingFolder, REPORT_NAME);
  try {
    // The repository may ignore only the final report filename. Establish
    // and verify an ignore rule for the staging file before writing content.
    await writeFile(join(stagingFolder, ".gitignore"), "*\n", {
      flag: "wx",
      mode: 0o600,
    });
    _assertUntrackedReport({
      existingFolder: stagingFolder,
      reportPath: stagedReport,
    });
    await writeFile(stagedReport, contents, { flag: "wx", mode: 0o600 });
    await _assertReportDestination({ reportPath, input });
    await rename(stagedReport, reportPath);
  } finally {
    await _removeStagedReport({ stagingFolder, stagedReport });
  }
}

/** Locates and writes the conversion report safely beside an export. */
export const ConversionReportFiles = {
  /** The filename of the conversion report written beside a saved export. */
  REPORT_NAME,

  /** Error shown when the report destination would replace the input. */
  REPORT_COLLISION,

  /** Finds a report folder and its closest existing canonical ancestor. */
  locateReportFolder: _locateReportFolder,

  /** Requires the report path to be outside Git or ignored and untracked. */
  assertUntrackedReport: _assertUntrackedReport,

  /** Writes the report atomically without exposing staged content to Git. */
  writePrivateReport: _writePrivateReport,
};
