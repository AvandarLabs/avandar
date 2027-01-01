/**
 * Content-inspection checks for Supabase migration files: storage-seed
 * conventions and enum-rebuild diff artifacts.
 */

import type {
  MigrationCheckResult,
  MigrationCheckStatus,
  MigrationsSnapshot,
} from "@ava-cli/SupabaseCli/SupabaseMigrationsCli/runMigrationChecks/runMigrationChecks.types";

/**
 * Marker for a migration that contains storage statements and nothing else.
 * Only a file carrying it may be replayed by the seed pass.
 */
const STORAGE_MARKER = "_STORAGE-";

/**
 * The rename `supabase db diff` emits when it decides to rebuild an enum
 * rather than leave an already-extended one alone.
 */
const ENUM_CHURN_PATTERN = /_old_version_to_be_dropped/i;

/**
 * A statement in a `_STORAGE-` file must mention a `storage` object. Matches
 * the quoted form too, because the diff tool writes `"storage"."objects"`.
 */
const STORAGE_SCHEMA_PATTERN = /"?\bstorage\b"?\s*\./i;

/**
 * The dollar-quoted body of a `create function` or `create procedure`
 * statement. Creating a routine does not run its body, so a body that reads
 * storage does not make the migration touch storage. A `do` block's body runs
 * with the migration, so this pattern leaves it alone. The statement must
 * start its line, with only spaces or tabs before it, so the words in a
 * comment or in the middle of a line never start a match.
 */
const ROUTINE_BODY_PATTERN =
  /^([ \t]*create\s+(?:or\s+replace\s+)?(?:function|procedure)\b[^;]*?)(\$\w*\$)[\s\S]*?\2/gim;

type MakeMigrationCheckResultOptions = {
  title: string;
  problems: readonly string[];
  passSummary: string;
  failSummary: string;
  failStatus?: MigrationCheckStatus;
  passDetails?: readonly string[];
  fixHints?: readonly string[];
};

/**
 * Builds a migration check result that passes when `problems` is empty and
 * fails otherwise. Used by `runMigrationChecks` and its content checks.
 */
export function makeMigrationCheckResult(
  options: Readonly<MakeMigrationCheckResultOptions>,
): MigrationCheckResult {
  const {
    title,
    problems,
    passSummary,
    failSummary,
    failStatus = "fail",
    passDetails = [],
    fixHints = [],
  } = options;

  return problems.length === 0
    ? { title, status: "pass", summary: passSummary, details: [...passDetails] }
    : {
        title,
        status: failStatus,
        summary: failSummary,
        details: [...problems, ...fixHints],
      };
}

/** SQL statements, with comments stripped and blanks dropped. */
function _splitStatements(contents: string): string[] {
  return contents
    .split("\n")
    .filter((line) => {
      return !line.trimStart().startsWith("--");
    })
    .join("\n")
    .split(";")
    .map((statement) => {
      return statement.trim();
    })
    .filter((statement) => {
      return statement.length > 0;
    });
}

function _findNonStorageStatements(
  options: Readonly<{ filename: string; contents: string }>,
): string[] {
  const { filename, contents } = options;
  return _splitStatements(contents)
    .filter((statement) => {
      return !STORAGE_SCHEMA_PATTERN.test(statement);
    })
    .map((statement) => {
      const firstLine = statement.split("\n")[0] ?? statement;
      return `${filename} has a non-storage statement, which the seed pass would run a second time: ${firstLine}. Fix: move it into its own migration ordered before this one, and keep this file storage-only.`;
    });
}

function _findNonIdempotentStatements(
  options: Readonly<{ filename: string; contents: string }>,
): string[] {
  const { filename, contents } = options;
  const statements = _splitStatements(contents);
  const droppedPolicies = new Set(
    statements.flatMap((statement) => {
      const dropped = /drop\s+policy\s+if\s+exists\s+("[^"]+"|\S+)/i.exec(
        statement,
      );
      return dropped?.[1] === undefined ? [] : [dropped[1]];
    }),
  );

  return statements.flatMap((statement) => {
    const createdPolicy = /create\s+policy\s+("[^"]+"|\S+)/i.exec(statement);
    if (createdPolicy?.[1] !== undefined) {
      return droppedPolicies.has(createdPolicy[1])
        ? []
        : [
            `${filename} creates policy ${createdPolicy[1]} with no matching "drop policy if exists", so replaying it fails with SQLSTATE 42710. Fix: add \`drop policy if exists ${createdPolicy[1]} on storage.objects;\` immediately before it.`,
          ];
    }

    const insertsBucket = /insert\s+into\s+storage\.buckets/i.test(statement);
    return insertsBucket && !/on\s+conflict/i.test(statement)
      ? [
          `${filename} inserts into storage.buckets with no "on conflict", so replaying it fails on the primary key. Fix: append \`on conflict (id) do nothing\`.`,
        ]
      : [];
  });
}

function _findStorageProblems(
  options: Readonly<{ filename: string; snapshot: MigrationsSnapshot }>,
): string[] {
  const { filename, snapshot } = options;
  const contents = snapshot.newMigrationContents[filename] ?? "";
  if (!filename.includes(STORAGE_MARKER)) {
    return [
      `${filename} touches storage but lacks the "${STORAGE_MARKER}" marker. Fix: rename it to <timestamp>${STORAGE_MARKER}<description>.sql and add it to [db.seed] sql_paths so the seed pass replays it.`,
    ];
  }

  // Only a seeded file is replayed, and only a replayed file has to be
  // idempotent.
  const isSeeded = snapshot.configToml.includes(filename);
  return [
    ...(isSeeded
      ? []
      : [
          `${filename} is not listed in [db.seed] sql_paths in supabase/config.toml, so it will not be replayed. Fix: add "./migrations/${filename}" to sql_paths, positioned after any file whose policies it narrows.`,
        ]),
    ..._findNonStorageStatements({ filename, contents }),
    ...(isSeeded ? _findNonIdempotentStatements({ filename, contents }) : []),
  ];
}

/**
 * Checks that storage migrations carry the `_STORAGE-` marker, are listed in
 * `[db.seed] sql_paths`, touch only `storage`, and are idempotent. Called by
 * `runMigrationChecks`.
 */
export function checkStorageConventions(
  snapshot: MigrationsSnapshot,
): MigrationCheckResult {
  const storageMigrations = Object.entries(snapshot.newMigrationContents)
    .filter(([filename, contents]) => {
      // Match against SQL the migration runs, never comments or the body of
      // a routine it only creates.
      const executedSql = contents.replace(ROUTINE_BODY_PATTERN, "$1$2$2");
      return (
        _splitStatements(executedSql).some((statement) => {
          return STORAGE_SCHEMA_PATTERN.test(statement);
        }) || filename.includes(STORAGE_MARKER)
      );
    })
    .map(([filename]) => {
      return filename;
    });

  const problems = storageMigrations.flatMap((filename) => {
    return _findStorageProblems({ filename, snapshot });
  });

  return makeMigrationCheckResult({
    title:
      "Storage migrations are marked, seeded, storage-only, and idempotent",
    problems,
    passSummary:
      storageMigrations.length === 0
        ? "no new storage migrations"
        : `${storageMigrations.length} storage migration(s) follow the seed rules`,
    failSummary: `${problems.length} storage convention problem(s)`,
  });
}

/**
 * Warns on enum rename-and-recreate blocks caused by declared value order
 * drifting from stored order. Called by `runMigrationChecks`.
 */
export function checkSchemaDiffArtifacts(
  snapshot: MigrationsSnapshot,
): MigrationCheckResult {
  const problems = Object.entries(snapshot.newMigrationContents).flatMap(
    ([filename, contents]) => {
      return contents.split("\n").flatMap((line, idx) => {
        const isChurn =
          !line.trimStart().startsWith("--") && ENUM_CHURN_PATTERN.test(line);
        return isChurn ? [`${filename}:${idx + 1}: ${line.trim()}`] : [];
      });
    },
  );

  return makeMigrationCheckResult({
    title: "No enum rebuilds from declared-order drift",
    problems,
    passSummary: "no enum rename-and-recreate blocks",
    failSummary: `${problems.length} enum rebuild statement(s) to confirm`,
    failStatus: "warn",
    fixHints: [
      "This is a reorder, not a new value: `alter type ... add value` appends a label at the end.",
      "Fix: the schema file usually lists a previously-appended label too early. Move it to the end of the enum so the declared order matches the stored order, then regenerate.",
      "Ship the rebuild only if you really intend to reorder: it rewrites every column using the type.",
    ],
  });
}
