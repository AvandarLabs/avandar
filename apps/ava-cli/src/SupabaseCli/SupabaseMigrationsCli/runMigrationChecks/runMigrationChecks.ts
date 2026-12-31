import { valLte } from "@avandar/utils";
import {
  checkSchemaDiffArtifacts,
  checkStorageConventions,
  makeMigrationCheckResult,
} from "./migrationContentChecks";
import type {
  MigrationCheckResult,
  MigrationsSnapshot,
} from "@ava-cli/SupabaseCli/SupabaseMigrationsCli/runMigrationChecks/runMigrationChecks.types";

/** `20260814114046_add_thing.sql`: 14 timestamp digits, then a description. */
const MIGRATION_FILENAME_PATTERN = /^(\d{14})_(.+)\.sql$/;

/** The 14-digit prefix, or undefined when the name is not a migration. */
function _getTimestamp(filename: string): string | undefined {
  return MIGRATION_FILENAME_PATTERN.exec(filename)?.[1];
}

/**
 * A migration timestamp read as a UTC date, or undefined when the digits do
 * not describe a real instant. `20261332...` parses as digits but is not a
 * date, and Postgres would happily apply it in the wrong order.
 */
function _parseTimestamp(timestamp: string): Date | undefined {
  const year = Number(timestamp.slice(0, 4));
  const month = Number(timestamp.slice(4, 6));
  const day = Number(timestamp.slice(6, 8));
  const hour = Number(timestamp.slice(8, 10));
  const minute = Number(timestamp.slice(10, 12));
  const second = Number(timestamp.slice(12, 14));

  const parsed = new Date(Date.UTC(year, month - 1, day, hour, minute, second));

  // Date.UTC rolls overflow forward (month 13 becomes January), so round-trip
  // the components to reject anything that was not already valid.
  const isRoundTrip =
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day &&
    parsed.getUTCHours() === hour &&
    parsed.getUTCMinutes() === minute &&
    parsed.getUTCSeconds() === second;

  return isRoundTrip ? parsed : undefined;
}

/** Migrations this branch adds, in filename order. */
function _getNewMigrations(snapshot: MigrationsSnapshot): string[] {
  const onBase = new Set(snapshot.baseBranchMigrations);
  return snapshot.workingTreeMigrations
    .filter((filename) => {
      return !onBase.has(filename);
    })
    .sort();
}

/** What is wrong with one migration's filename, and how to fix it. */
function _findFilenameProblem({
  filename,
  now,
}: Readonly<{ filename: string; now: Date }>): string | undefined {
  const timestamp = _getTimestamp(filename);
  if (timestamp === undefined) {
    return `${filename} does not match <14-digit-timestamp>_<description>.sql. Fix: rename it, for example 20260814120000_${filename.replace(/\.sql$/, "")}.sql, or regenerate it with \`pnpm db:new-migration <name>\`.`;
  }

  const parsed = _parseTimestamp(timestamp);
  if (parsed === undefined) {
    return `${filename} has a timestamp that is not a real UTC date. Fix: rename it using a real YYYYMMDDHHMMSS instant.`;
  }

  return parsed.getTime() > now.getTime()
    ? `${filename} is dated in the future, so it sorts ahead of every migration written between now and then. Fix: rename it with the current UTC timestamp, and check your system clock if the tool generated it.`
    : undefined;
}

/** Every migration filename parses, and none is dated in the future. */
function _checkFilenames(snapshot: MigrationsSnapshot): MigrationCheckResult {
  const newMigrations = _getNewMigrations(snapshot);
  const problems = newMigrations.flatMap((filename) => {
    const problem = _findFilenameProblem({ filename, now: snapshot.now });
    return problem === undefined ? [] : [problem];
  });

  return makeMigrationCheckResult({
    title: "Migration filenames are well-formed and not future-dated",
    problems,
    passSummary:
      newMigrations.length === 0
        ? "no new migrations to check"
        : `${newMigrations.length} new migration(s) named correctly`,
    failSummary: `${problems.length} filename problem(s)`,
  });
}

/** No two migrations share a timestamp. */
function _checkDuplicateTimestamps(
  snapshot: MigrationsSnapshot,
): MigrationCheckResult {
  const byTimestamp = new Map<string, string[]>();
  snapshot.workingTreeMigrations.forEach((filename) => {
    const timestamp = _getTimestamp(filename);
    if (timestamp === undefined) {
      return;
    }
    byTimestamp.set(timestamp, [
      ...(byTimestamp.get(timestamp) ?? []),
      filename,
    ]);
  });

  const problems = [...byTimestamp.entries()]
    .filter(([, filenames]) => {
      return filenames.length > 1;
    })
    .map(([timestamp, filenames]) => {
      return `${timestamp} is used by: ${filenames.join(", ")}. Fix: bump one of them by a second so the apply order is explicit rather than a tiebreak.`;
    });

  return makeMigrationCheckResult({
    title: "Migration timestamps are unique",
    problems,
    passSummary: `${snapshot.workingTreeMigrations.length} migration(s), no duplicate timestamps`,
    failSummary: `${problems.length} duplicated timestamp(s)`,
  });
}

/**
 * Every migration this branch adds sorts after the newest one on the base
 * branch.
 */
function _checkOrderingAgainstBase(
  snapshot: MigrationsSnapshot,
): MigrationCheckResult {
  const title = `New migrations sort after everything on "${snapshot.baseBranch}"`;
  const newMigrations = _getNewMigrations(snapshot);
  const latestOnBase = [...snapshot.baseBranchMigrations].sort().pop();

  if (newMigrations.length === 0 || latestOnBase === undefined) {
    const summary =
      newMigrations.length === 0
        ? `no migrations added on top of "${snapshot.baseBranch}"`
        : `"${snapshot.baseBranch}" has no migrations to conflict with`;
    return { title, status: "pass", summary, details: [] };
  }

  const problems = newMigrations
    .filter(valLte(latestOnBase))
    .map((filename) => {
      return `${filename} sorts earlier than ${latestOnBase} and would apply out of order`;
    });

  return makeMigrationCheckResult({
    title,
    problems,
    passSummary: `${newMigrations.length} new migration(s) sort after ${latestOnBase}`,
    passDetails: newMigrations.map((filename) => {
      return `${filename} (new)`;
    }),
    failSummary: `${problems.length} migration(s) sort before the tip of "${snapshot.baseBranch}"`,
    fixHints: [
      "Fix: rename the file(s) with a timestamp later than the one above.",
    ],
  });
}

/** Migrations already on the base branch were not edited. */
function _checkNoEditsToAppliedMigrations(
  snapshot: MigrationsSnapshot,
): MigrationCheckResult {
  return makeMigrationCheckResult({
    title: "Migrations already on the base branch were not modified",
    problems: snapshot.modifiedExistingMigrations,
    passSummary: "no already-applied migration was edited",
    failSummary: `${snapshot.modifiedExistingMigrations.length} already-applied migration(s) edited`,
    fixHints: [
      `Fix: revert these and put the change in a new migration. Databases that ran "${snapshot.baseBranch}" will never re-apply them.`,
    ],
  });
}

/**
 * Every migration check, in the order they are printed.
 *
 * Pure: all input arrives on `snapshot`, so the caller owns git and the
 * filesystem and these stay testable.
 */
export function runMigrationChecks(
  snapshot: Readonly<MigrationsSnapshot>,
): MigrationCheckResult[] {
  return [
    _checkFilenames(snapshot),
    _checkDuplicateTimestamps(snapshot),
    _checkOrderingAgainstBase(snapshot),
    _checkNoEditsToAppliedMigrations(snapshot),
    checkStorageConventions(snapshot),
    checkSchemaDiffArtifacts(snapshot),
  ];
}
