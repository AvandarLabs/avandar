import { PrivilegeSql } from "./PrivilegeSql/PrivilegeSql";
import { SupabaseFiles } from "./SupabaseFiles/SupabaseFiles";
import type { Declarations } from "./PrivilegeReconciliation/PrivilegeReconciliation";
import type { Scope } from "./PrivilegeSql/PrivilegeSql";

/** Parsed command-line flags for `reconcile-privileges`. */
export type ReconcilePrivilegesCliOptions = {
  isAppend: boolean;
  isSqlOnly: boolean;
  isDebugSql: boolean;
  databaseUrl: string | undefined;
  explicitFile: string | undefined;
};

/** Parses CLI flags from `process.argv.slice(2)`. */
export function getReconcilePrivilegesCliOptions(
  argv: readonly string[],
): ReconcilePrivilegesCliOptions {
  return {
    isAppend: argv.includes("--append"),
    isSqlOnly: argv.includes("--sql"),
    isDebugSql: argv.includes("--debug-sql"),
    databaseUrl: (() => {
      const flag = argv.findIndex((arg) => {
        return arg === "--db-url";
      });
      return flag === -1 ? undefined : argv[flag + 1];
    })(),
    explicitFile: argv.find((arg, index) => {
      return !arg.startsWith("--") && argv[index - 1] !== "--db-url";
    }),
  };
}

/**
 * Refuses `--append` outside `pnpm db:new-migration`, which is the only place
 * it is a correct step. Exits 1 rather than returning, so no caller can carry
 * on with a half-finished migration.
 */
export function assertAppendRunsInsidePipeline(isAppend: boolean): void {
  if (isAppend && process.env.AVANDAR_MIGRATION_PIPELINE !== "1") {
    console.error(
      "--append is a step inside `pnpm db:new-migration`, not a command to run on its own: alone it skips the no-op view strip that must precede it and the re-verification that must follow, so it leaves a migration that looks finished and is not. Run `pnpm db:new-migration <name>`.",
    );
    process.exit(1);
  }
}

type ReportUndeclaredFunctionsOptions = Readonly<{
  runSql: (sql: string) => string;
  scope: Scope;
  declarations: Readonly<Declarations>;
  /** Selects the wording only. The caller decides the exit code. */
  isBlocking: boolean;
}>;

/**
 * Reports every function in scope that no schema file revokes, and returns how
 * many there are. A non-zero count is a gate failure: `PUBLIC` keeps the
 * EXECUTE Postgres grants on creation, so `anon` can call each one.
 */
function _reportUndeclaredFunctions(
  options: ReportUndeclaredFunctionsOptions,
): number {
  const { runSql, scope, declarations, isBlocking } = options;
  const undeclared = runSql(
    PrivilegeSql.getUndeclaredFunctionsSql({
      scope,
      declaredSignatures: declarations.revokedFunctionSignatures,
    }),
  )
    .split("\n")
    .map((line) => {
      return line.trim();
    })
    .filter((line) => {
      return line !== "";
    });
  if (undeclared.length > 0) {
    const label = isBlocking ? "UNDECLARED FUNCTIONS" : "WARNING";
    console.log(
      `\n${label}: ${undeclared.length} function(s) are not revoked by any schema file, so PUBLIC keeps the EXECUTE that Postgres grants on creation, which means \`anon\` can call them:`,
    );
    undeclared.forEach((signature) => {
      console.log(`  ${signature}`);
    });
    console.log(
      "\nGive each one an explicit `revoke execute on function ... from public, anon, authenticated, service_role;` in its schema file, followed by a `grant` for every role that genuinely needs it. Roles that need it are: any role named by a policy that calls the function (a policy expression is evaluated as the calling role), any role that calls it as an rpc, and any role that runs a statement whose SECURITY INVOKER trigger calls it. A trigger function itself needs no grant.",
    );
  }
  return undeclared.length;
}

/** Shared context for ending a privilege reconciliation run. */
export type FinishReconciliationOptions = Readonly<{
  isAppend: boolean;
  repoRoot: string;
  explicitFile: string | undefined;
  runSql: (sql: string) => string;
  scope: Scope;
  declarations: Readonly<Declarations>;
  statements: readonly string[];
}>;

/**
 * Ends a run whose privileges already match the declarations. Exits 1 when a
 * function is still undeclared, which is the gate's only remaining failure.
 */
export function finishWithoutDrift(options: FinishReconciliationOptions): void {
  const { isAppend, runSql, scope, declarations } = options;
  console.log(
    "The database's privileges match supabase/schemas/ exactly. Nothing to do.",
  );
  const undeclared = _reportUndeclaredFunctions({
    runSql,
    scope,
    declarations,
    isBlocking: !isAppend,
  });
  if (undeclared > 0 && !isAppend) {
    process.exit(1);
  }
}

/**
 * Ends a run that owes statements: prints them, then either appends them to
 * the newest migration under `--append` or exits 1 as a gate failure.
 */
export function finishWithDrift(options: FinishReconciliationOptions): void {
  const {
    isAppend,
    repoRoot,
    explicitFile,
    runSql,
    scope,
    declarations,
    statements,
  } = options;
  console.log("\nStatements needed to match supabase/schemas/:\n");
  statements.forEach((statement) => {
    console.log(`  ${statement}`);
  });
  const undeclared = _reportUndeclaredFunctions({
    runSql,
    scope,
    declarations,
    isBlocking: !isAppend,
  });

  if (!isAppend) {
    console.log(
      "\nDRIFT: the migrations do not reproduce the declared privileges. Run `pnpm db:new-migration <name>` to generate a migration that includes the statements above.",
    );
    process.exit(1);
  }

  SupabaseFiles.appendStatementsToMigration({
    migrationFile:
      explicitFile ?? SupabaseFiles.getNewestMigrationPath(repoRoot),
    statements,
  });
  if (undeclared > 0) {
    console.log(
      "The append is complete, but the functions listed above still have no declaration. The verification step that follows will fail until they do.",
    );
  }
}
