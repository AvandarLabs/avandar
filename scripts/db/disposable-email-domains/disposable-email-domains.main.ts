import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { program } from "commander";
import { match } from "ts-pattern";
import { CliTheme } from "../../../apps/ava-cli/src/utils/CliTheme/CliTheme";
import { DisposableEmailDomains } from "./DisposableEmailDomains/DisposableEmailDomains";
import { PlannedWrites } from "./PlannedWrites/PlannedWrites";
import { RefreshFailure } from "./RefreshFailure/RefreshFailure";
import { UpstreamDownload } from "./UpstreamDownload/UpstreamDownload";
import type {
  ListKey,
  RefreshBlock,
  RefreshPlan,
} from "./DisposableEmailDomains/DisposableEmailDomains.types";
import type { PlannedWrite } from "./PlannedWrites/PlannedWrites";
import type { RefreshFailureMessage } from "./RefreshFailure/RefreshFailure";

/** The name in failure lines. It matches the pnpm script name. */
const COMMAND_NAME = "db:refresh-disposable-domains";

const LIST_DIRECTORY = dirname(fileURLToPath(import.meta.url));
const LIST_DIRECTORY_LABEL = "scripts/db/disposable-email-domains";
const MIGRATIONS_DIRECTORY = join(
  LIST_DIRECTORY,
  "..",
  "..",
  "..",
  "supabase",
  "migrations",
);
const MIGRATIONS_DIRECTORY_LABEL = "supabase/migrations";

/** What every sync migration's file name ends with, after its timestamp. */
const SYNC_MIGRATION_SUFFIX = "_sync_disposable_email_domains.sql";

/** The file name of each list, for both file paths and messages. */
const LIST_FILE_NAME_FROM_KEY: Readonly<Record<ListKey, string>> = {
  upstream: "upstream-blocklist.txt",
  extraBlocked: "extra-blocked.txt",
  exempt: "exempt.txt",
  previousEffective: "effective.txt",
};
const UPSTREAM_FILE = join(LIST_DIRECTORY, LIST_FILE_NAME_FROM_KEY.upstream);
const EXTRA_BLOCKED_FILE = join(
  LIST_DIRECTORY,
  LIST_FILE_NAME_FROM_KEY.extraBlocked,
);
const EXEMPT_FILE = join(LIST_DIRECTORY, LIST_FILE_NAME_FROM_KEY.exempt);
const EFFECTIVE_FILE = join(
  LIST_DIRECTORY,
  LIST_FILE_NAME_FROM_KEY.previousEffective,
);

const HELP_EXAMPLES = `
Examples:
  $ pnpm db:refresh-disposable-domains
      Download the latest upstream list, then write a migration if the
      list changed.

  $ pnpm db:refresh-disposable-domains --no-download
      Rebuild effective.txt and any migration from the committed upstream
      list, after editing extra-blocked.txt or exempt.txt.

A refresh stops, and writes nothing, when the upstream list is implausibly short
or the change would remove a large share of the current list.
Exit status is 0 when the refresh completes, and 1 when it stops or fails.
`;

type FindEarlyBlockOptions = Readonly<{
  shouldDownload: boolean;
  extraBlockedContents: string | undefined;
  exemptContents: string | undefined;
  previousEffectiveContents: string | undefined;
  localUpstreamContents: string | undefined;
  syncMigrationExists: boolean;
}>;

type MakePlannedWritesOptions = Readonly<{
  plan: RefreshPlan;
  downloadedUpstreamContents: string | undefined;
  migrationFileName: string;
}>;

/** Turns a refresh block into the problem and fix a user needs to see. */
function _describeBlock(block: Readonly<RefreshBlock>): RefreshFailureMessage {
  return match(block)
    .with({ reason: "missingList", list: "upstream" }, () => {
      return {
        problem: `${LIST_FILE_NAME_FROM_KEY.upstream} is missing.`,
        fix: `Run pnpm ${COMMAND_NAME} without --no-download to fetch it.`,
      };
    })
    .with({ reason: "missingList", list: "previousEffective" }, () => {
      return {
        problem: `${LIST_FILE_NAME_FROM_KEY.previousEffective} is missing, but a sync migration already exists in ${MIGRATIONS_DIRECTORY_LABEL}.`,
        fix: `Nothing was written. Restore ${LIST_DIRECTORY_LABEL}/${LIST_FILE_NAME_FROM_KEY.previousEffective} from git (git restore -- ${LIST_DIRECTORY_LABEL}/${LIST_FILE_NAME_FROM_KEY.previousEffective}), then run the command again.`,
      };
    })
    .with({ reason: "missingList" }, ({ list }) => {
      const fileName = LIST_FILE_NAME_FROM_KEY[list];
      return {
        problem: `${fileName} is missing.`,
        fix: `Restore it with git restore -- ${LIST_DIRECTORY_LABEL}/${fileName}, or create it with only comment lines if you want no entries.`,
      };
    })
    .with({ reason: "invalidListLine" }, ({ list, line }) => {
      return {
        problem: `${LIST_FILE_NAME_FROM_KEY[list]} has a line that is not a plain domain: ${RefreshFailure.makeEchoTextFromLine(line)}`,
        fix: "Nothing was written. Fix or remove that line, then run the command again.",
      };
    })
    .with({ reason: "upstreamTooSmall" }, (upstreamBlock) => {
      return {
        problem: `The upstream list has ${upstreamBlock.domainCount} domains, fewer than the ${upstreamBlock.minimumDomainCount} required.`,
        fix: "Nothing was written. Run the command again later, or check the upstream repository.",
      };
    })
    .with({ reason: "tooManyRemoved" }, (removalBlock) => {
      return {
        problem: `This refresh would remove ${removalBlock.removedCount} of the ${removalBlock.previousCount} domains in effective.txt, more than ${removalBlock.maximumRemovedPercent} percent.`,
        fix: "Nothing was written. Compare the upstream commit in upstream-blocklist.txt with the previous one. If the removal is intended, raise MAXIMUM_REMOVED_PERCENT in DisposableEmailDomains.ts, then run again.",
      };
    })
    .exhaustive();
}

function _readFileIfPresent(filePath: string): string | undefined {
  if (!existsSync(filePath)) {
    return undefined;
  }
  return readFileSync(filePath, "utf8");
}

/** Whether a sync migration exists, which makes effective.txt required. */
function _hasSyncMigration(): boolean {
  return readdirSync(MIGRATIONS_DIRECTORY).some((fileName) => {
    return fileName.endsWith(SYNC_MIGRATION_SUFFIX);
  });
}

function _buildMigrationTimestamp(now: Date): string {
  return now.toISOString().replaceAll(/[-:T]/g, "").slice(0, 14);
}

/**
 * The first local list that stops the refresh, found before any network call.
 * A downloaded upstream list is checked later, once it has been fetched.
 */
function _findEarlyBlock(
  options: FindEarlyBlockOptions,
): RefreshBlock | undefined {
  return [
    DisposableEmailDomains.getListBlockFromContents({
      list: "extraBlocked",
      contents: options.extraBlockedContents,
    }),
    DisposableEmailDomains.getListBlockFromContents({
      list: "exempt",
      contents: options.exemptContents,
    }),
    DisposableEmailDomains.getListBlockFromContents({
      list: "previousEffective",
      contents: options.previousEffectiveContents,
      syncMigrationExists: options.syncMigrationExists,
    }),
    options.shouldDownload
      ? undefined
      : DisposableEmailDomains.getListBlockFromContents({
          list: "upstream",
          contents: options.localUpstreamContents,
        }),
  ].find((listBlock) => {
    return listBlock !== undefined;
  });
}

/**
 * The candidate writes in the order the refresh needs them: the upstream list,
 * then the migration, then effective.txt. PlannedWrites skips any that would
 * not change a file. The migration names effective.txt as the write that must
 * follow it, so a failure there tells the user what to delete.
 */
function _makePlannedWrites(options: MakePlannedWritesOptions): PlannedWrite[] {
  const upstreamWrites =
    options.downloadedUpstreamContents === undefined
      ? []
      : [
          {
            targetPath: UPSTREAM_FILE,
            fileContents: options.downloadedUpstreamContents,
          },
        ];
  const { migrationSql } = options.plan;
  const migrationWrites =
    migrationSql === undefined
      ? []
      : [
          {
            targetPath: join(MIGRATIONS_DIRECTORY, options.migrationFileName),
            fileContents: migrationSql,
            fixIfLaterWriteFails: `Delete ${MIGRATIONS_DIRECTORY_LABEL}/${options.migrationFileName} before running the command again, because ${LIST_FILE_NAME_FROM_KEY.previousEffective} was not updated.`,
          },
        ];
  const effectiveWrites = [
    {
      targetPath: EFFECTIVE_FILE,
      fileContents: options.plan.effectiveFileContents,
    },
  ];
  return [...upstreamWrites, ...migrationWrites, ...effectiveWrites];
}

/** Prints what the applied plan changed, as the last line of a refresh. */
function _reportAppliedPlan(
  options: Readonly<{
    plan: RefreshPlan;
    migrationFileName: string;
    updatedFileNames: readonly string[];
  }>,
): void {
  const listFileNames = options.updatedFileNames.filter((fileName) => {
    return fileName !== options.migrationFileName;
  });
  if (listFileNames.length > 0) {
    CliTheme.info(`Updated ${listFileNames.join(", ")}.`);
  }
  if (options.plan.migrationSql === undefined) {
    CliTheme.success("The list is unchanged. No migration written.");
    return;
  }
  const { addedDomains, removedDomains } = options.plan.domainDelta;
  CliTheme.success(
    `Wrote ${MIGRATIONS_DIRECTORY_LABEL}/${options.migrationFileName}: ${addedDomains.length} added, ${removedDomains.length} removed.`,
  );
}

function _applyRefreshPlan(
  options: Readonly<{
    plan: RefreshPlan;
    downloadedUpstreamContents: string | undefined;
  }>,
): void {
  const migrationFileName = `${_buildMigrationTimestamp(new Date())}${SYNC_MIGRATION_SUFFIX}`;
  const changedWrites = PlannedWrites.keepChangedWrites({
    writes: _makePlannedWrites({
      plan: options.plan,
      downloadedUpstreamContents: options.downloadedUpstreamContents,
      migrationFileName,
    }),
  });
  if (changedWrites.length > 0) {
    CliTheme.progress("Writing the list files.");
  }
  const updatedFileNames = PlannedWrites.applyInOrder({
    writes: changedWrites,
  });
  _reportAppliedPlan({
    plan: options.plan,
    migrationFileName,
    updatedFileNames,
  });
}

/**
 * Reads the local lists and stops early on a bad one. Then it downloads when
 * asked, plans the refresh, and applies the plan when every guard passes.
 */
async function _refreshDomainList(
  options: Readonly<{ shouldDownload: boolean }>,
): Promise<void> {
  CliTheme.progress("Checking the list files.");
  const extraBlockedContents = _readFileIfPresent(EXTRA_BLOCKED_FILE);
  const exemptContents = _readFileIfPresent(EXEMPT_FILE);
  const previousEffectiveContents = _readFileIfPresent(EFFECTIVE_FILE);
  const localUpstreamContents = _readFileIfPresent(UPSTREAM_FILE);
  const syncMigrationExists = _hasSyncMigration();
  const earlyBlock = _findEarlyBlock({
    shouldDownload: options.shouldDownload,
    extraBlockedContents,
    exemptContents,
    previousEffectiveContents,
    localUpstreamContents,
    syncMigrationExists,
  });
  if (earlyBlock !== undefined) {
    throw RefreshFailure.fromMessage(_describeBlock(earlyBlock));
  }

  const downloadedUpstreamContents = options.shouldDownload
    ? await UpstreamDownload.downloadFileContents()
    : undefined;
  const outcome = DisposableEmailDomains.makeRefreshOutcomeFromListContents({
    upstreamContents: downloadedUpstreamContents ?? localUpstreamContents,
    extraBlockedContents,
    exemptContents,
    previousEffectiveContents,
    syncMigrationExists,
  });
  if (outcome.status === "blocked") {
    throw RefreshFailure.fromMessage(_describeBlock(outcome.block));
  }
  _applyRefreshPlan({ plan: outcome.plan, downloadedUpstreamContents });
}

/** Runs the refresh. A stop prints its problem and fix, then exits with 1. */
async function _runRefresh(
  options: Readonly<{ shouldDownload: boolean }>,
): Promise<void> {
  try {
    await _refreshDomainList(options);
  } catch (error) {
    const failure = RefreshFailure.isFailure(error)
      ? { problem: error.message, fix: error.fix }
      : {
          problem: RefreshFailure.getMessageFromError(error),
          fix: `Run pnpm ${COMMAND_NAME} again. If it fails the same way, report the message above.`,
        };
    CliTheme.error({
      command: COMMAND_NAME,
      message: failure.problem,
      hint: failure.fix,
    });
    process.exitCode = 1;
  }
}

/** Sets the help text, and prints a bad invocation as a failure line. */
function _configureProgram(): void {
  program
    .name(`pnpm ${COMMAND_NAME}`)
    .description(
      "Refresh the disposable email domain list and write the migration that applies the change. By default the latest upstream list is downloaded first. Never connects to a database.",
    )
    .option(
      "--no-download",
      "Skip the download, and rebuild from the committed upstream-blocklist.txt. Use after editing extra-blocked.txt or exempt.txt.",
    )
    .addHelpText("after", HELP_EXAMPLES)
    .showHelpAfterError()
    .configureOutput({
      outputError: (errorText, write) => {
        const message = errorText.replace(/^error: /u, "").trim();
        CliTheme.makeErrorLines({
          command: COMMAND_NAME,
          message,
          hint: `Run pnpm ${COMMAND_NAME} --help to see the options.`,
          isColorEnabled: CliTheme.isColorEnabled({
            stream: process.stderr,
            env: process.env,
          }),
        }).forEach((line) => {
          write(`${line}\n`);
        });
      },
    });
}

async function _main(): Promise<void> {
  _configureProgram();
  program.parse();
  const { download: shouldDownload } = program.opts<{ download: boolean }>();
  await _runRefresh({ shouldDownload });
}

await _main();
