/**
 * Reconciles the local database's privileges with what `supabase/schemas/`
 * declares, and emits the exact SQL for any gap.
 *
 * WHY THIS EXISTS
 *
 * `supabase db diff` is not a complete ACL reconciler, and the gaps are not
 * guesses. Each row below was measured by putting one deliberate delta into
 * `supabase/schemas/` and reading what the diff emitted:
 *
 *   table grant added or removed ....... migra emits it
 *   column privileges ................. migra emits NOTHING
 *   schema privileges ................. migra emits NOTHING
 *   view grants ....................... migra emits NOTHING
 *   alter default privileges .......... migra emits NOTHING
 *
 * The last four are exactly the categories this repo depends on:
 * `00.default_privileges.sql` is what keeps every new relation private, and it
 * is invisible to the diff. Without this script, a change to it produces an
 * empty migration and the database silently keeps the old, permissive default.
 *
 * HOW IT DECIDES
 *
 * It never parses a `grant` statement to work out what it means. Postgres does
 * that. In ONE rolled-back transaction it:
 *
 *   1. strips relation, column, and schema privileges for the four Data API
 *      grantees back to the state a freshly created object has,
 *   2. replays every privilege declaration from `supabase/schemas/`, in the
 *      order the CLI applies those files,
 *   3. reads the resulting ACLs out of the catalogs, and
 *   4. rolls back.
 *
 * Step 3 is therefore the ACL a from-scratch schema build produces. Comparing
 * it
 * with the ACL the database actually has yields the missing statements.
 *
 * Functions and default privileges are deliberately NOT stripped in step 1.
 * Their declarations are absolute (`revoke ... from public, anon,
 * authenticated,
 * service_role` names every grantee we manage), so replaying them lands on the
 * declared state from any starting point. Relations, columns, and schemas
 * declare only positive grants, so they have to start from empty for the replay
 * to mean anything. The one function exception is `supabase_auth_admin` on the
 * functions that declare it: their revoke does not name that role, so step 1
 * strips it from them too.
 *
 * WHAT MAKES THE "EMPTY" ASSUMPTION SAFE
 *
 * It is asserted, not assumed. After the replay the transaction creates a
 * throwaway table in each managed schema and checks that it arrived with no
 * privileges for any Data API grantee. If a future default privilege makes that
 * false, the script aborts and says so rather than emitting a wrong answer.
 *
 * SCOPE
 *
 * - Managed for relations, columns, and functions: `public` plus every schema
 *   the schema files create.
 * - Managed for schema ACLs: only the schemas the schema files create. The
 *   `public` schema's own ACL is Supabase's, not ours, so it is left alone.
 * - Managed for default privileges: only schemas named by an
 *   `alter default privileges` declaration.
 * - Managed for `supabase_auth_admin`, the role Supabase Auth calls a hook
 *   as: only functions whose schema file names that role in a `grant` or
 *   `revoke`. Its privileges everywhere else belong to Supabase, so they are
 *   never read, revoked, or re-granted.
 *
 * Anything undeclared is unmanaged, which is why the run also FAILS on a
 * function that no schema file revokes. A function is the one object class
 * Postgres will not let you deny by default: it grants EXECUTE to `PUBLIC` on
 * creation and `alter default privileges` cannot suppress it, so a function
 * nobody revoked is a function `anon` can call, so the check exits 1 in gate
 * mode. Do not soften it back to a warning: a warning nothing reads lets a
 * `security definer` helper that returns another tenant's member ids sit in
 * the `anon` surface with `test:db` green over it.
 *
 * USAGE
 *
 * Deliberately not a package script. Every failure it reports is fixed by
 * `pnpm db:new-migration`, never by re-running this, so exposing it in
 * `package.json` would offer a re-check that cannot see the fix: a schema-file
 * edit does not change `supabase/migrations/`, and this gate measures the
 * migrations. `pnpm test:db` calls the shell script by path, and so should any
 * other caller.
 *
 *   SH=./scripts/db/reconcile-privileges/reconcile-privileges.sh
 *   pnpm exec $SH                 # gate; exit 1 on drift
 *   pnpm exec $SH --sql           # print only the SQL it wants
 *   pnpm exec $SH --db-url <url>  # gate a remote environment
 *
 * `pnpm exec`, not a bare path: this runs through `vite-node`, which only
 * resolves with `node_modules/.bin` on PATH. `pnpm test:db` and
 * `pnpm db:new-migration` get that for free, being package scripts themselves.
 *
 * `--db-url` is the one use with no enclosing workflow: there is no
 * `db:new-migration` for staging or production, so an ACL audit of a deployed
 * database runs this directly.
 *
 * `--append` writes the SQL into a migration, and it refuses to run outside
 * `pnpm db:new-migration`. On its own it would skip the no-op view strip that
 * has to come first and the re-verification that has to come after, leaving a
 * migration that looks finished and is not.
 *
 * The gate has to run against a database built from `supabase/migrations/`
 * alone, because the question it answers is "does applying our migrations
 * reproduce our declared ACL?". `pnpm test:db` runs it right after
 * `supabase test db`, which is exactly that.
 */

import {
  getLocalDatabaseConfigFromRepoRoot,
  makeSqlRunner,
} from "../utils/PsqlUtils/PsqlUtils";
import { PrivilegeReconciliation } from "./PrivilegeReconciliation/PrivilegeReconciliation";
import { PrivilegeSql } from "./PrivilegeSql/PrivilegeSql";
import {
  assertAppendRunsInsidePipeline,
  finishWithDrift,
  finishWithoutDrift,
  getReconcilePrivilegesCliOptions,
} from "./reconcilePrivilegesCliHelpers";
import { SupabaseFiles } from "./SupabaseFiles/SupabaseFiles";
import type {
  AclEntry,
  Declarations,
} from "./PrivilegeReconciliation/PrivilegeReconciliation";
import type { Scope } from "./PrivilegeSql/PrivilegeSql";

function _getScopeFromDeclarations(
  declarations: Readonly<Declarations>,
): Scope {
  return {
    relationSchemas: ["public", ...declarations.createdSchemas],
    schemaAclSchemas: declarations.createdSchemas,
    defaultAclSchemas: declarations.defaultAclSchemas,
    authAdminFunctionSignatures: declarations.authAdminFunctionSignatures,
  };
}

function _getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    const withStderr = error as Error & { stderr?: Buffer | string };
    const stderr =
      withStderr.stderr === undefined ? "" : String(withStderr.stderr).trim();
    return stderr === "" ? error.message : stderr;
  }
  return String(error);
}

function _getDeclaredSnapshot(
  options: Readonly<{
    runSql: (sql: string) => string;
    scope: Scope;
    declarations: Readonly<Declarations>;
  }>,
): AclEntry[] {
  const { runSql, scope, declarations } = options;
  return PrivilegeSql.parseSnapshot(
    runSql(PrivilegeSql.getReplaySql({ scope, declarations })),
  );
}

/**
 * Runs one snapshot read and exits 1 with `whatFailed` in the message if it
 * throws. Both snapshots need identical failure handling and neither has a
 * useful fallback, so a caught error is the end of the run.
 */
function _readSnapshotOrExit(
  options: Readonly<{ whatFailed: string; read: () => AclEntry[] }>,
): AclEntry[] {
  const { whatFailed, read } = options;
  try {
    return read();
  } catch (error) {
    console.error(`Could not ${whatFailed}: ${_getErrorMessage(error)}`);
    process.exit(1);
  }
}

type GetRunContextResult = {
  repoRoot: string;
  runSql: (sql: string) => string;
  declarations: Declarations;
  scope: Scope;
};

/**
 * Everything a run needs before it can compare anything: where the repo is,
 * how to reach the database, and what `supabase/schemas/` declares.
 */
function _getRunContext(databaseUrl: string | undefined): GetRunContextResult {
  const repoRoot = process.cwd();
  const runSql = makeSqlRunner({
    ...getLocalDatabaseConfigFromRepoRoot(repoRoot),
    databaseUrl,
  });
  const declarations = PrivilegeReconciliation.getDeclarationsFromSchemaFiles(
    SupabaseFiles.getOrderedSchemaFiles(repoRoot).map(SupabaseFiles.readFile),
  );
  return {
    repoRoot,
    runSql,
    declarations,
    scope: _getScopeFromDeclarations(declarations),
  };
}

function _readActualAndDeclaredSnapshots(
  options: Readonly<{
    runSql: (sql: string) => string;
    scope: Scope;
    declarations: Readonly<Declarations>;
  }>,
): { actual: AclEntry[]; declared: AclEntry[] } {
  const { runSql, scope, declarations } = options;
  const actual = _readSnapshotOrExit({
    whatFailed: "read privileges from the local database",
    read: () => {
      return PrivilegeSql.parseSnapshot(
        runSql(PrivilegeSql.getSnapshotSql(scope)),
      );
    },
  });
  const declared = _readSnapshotOrExit({
    whatFailed: "replay the declarations from supabase/schemas/",
    read: () => {
      return _getDeclaredSnapshot({ runSql, scope, declarations });
    },
  });
  return { actual, declared };
}

function main(): void {
  const { isAppend, isSqlOnly, isDebugSql, databaseUrl, explicitFile } =
    getReconcilePrivilegesCliOptions(process.argv.slice(2));
  assertAppendRunsInsidePipeline(isAppend);

  const { repoRoot, runSql, declarations, scope } = _getRunContext(databaseUrl);

  if (isDebugSql) {
    console.log(PrivilegeSql.getReplaySql({ scope, declarations }));
    return;
  }

  const { actual, declared } = _readActualAndDeclaredSnapshots({
    runSql,
    scope,
    declarations,
  });
  const { surplus, missing, statements } = PrivilegeReconciliation.reconcile({
    actual,
    declared,
  });

  if (isSqlOnly) {
    console.log(statements.join("\n"));
    process.exit(statements.length === 0 ? 0 : 1);
  }

  console.log(
    `Declared privileges: ${declared.length} · in database: ${actual.length} · ` +
      `surplus: ${surplus.length} · missing: ${missing.length}`,
  );

  const finishOptions = {
    isAppend,
    repoRoot,
    explicitFile,
    runSql,
    scope,
    declarations,
    statements,
  };
  if (statements.length === 0) {
    finishWithoutDrift(finishOptions);
    return;
  }
  finishWithDrift(finishOptions);
}

main();
