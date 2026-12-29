import { splitSqlStatements } from "../../utils/splitSqlStatements/splitSqlStatements";
import { getStatementsForObject } from "./privilegeStatementBuilders";
import type { PrivilegeObjectKey } from "./privilegeStatementBuilders";
import { propEq } from "@avandar/utils";

/** The four grantees that make up the Data API surface. */
export const DATA_API_GRANTEES = [
  "PUBLIC",
  "anon",
  "authenticated",
  "service_role",
] as const;

/**
 * The role the Supabase Auth server connects as, and so the role an Auth hook
 * function must grant EXECUTE to.
 *
 * Managed only on a function whose schema file names it in a `grant` or
 * `revoke`. Everywhere else it stays invisible to the reconciler, so a
 * generated migration never revokes a Supabase-internal privilege that
 * `supabase/schemas/` says nothing about.
 */
export const AUTH_ADMIN_GRANTEE = "supabase_auth_admin";

/**
 * The object classes a privilege can sit on. `default` is not an object: it is
 * a row in `pg_default_acl`, keyed by schema and object class.
 */
export type AclKind = "relation" | "column" | "function" | "schema" | "default";

/**
 * One privilege held by one grantee on one object. This is the unit both sides
 * of the comparison are reduced to, so a diff is plain set arithmetic.
 */
export type AclEntry = {
  kind: AclKind;
  /**
   * Already-quoted, directly usable in a `grant`/`revoke`: `"public"."maps"`,
   * `"public"."fn"(uuid)`, `"analytics"`, or `"public"|r` for a default.
   */
  object: string;
  /** Quoted column name, or `""` for everything that is not a column ACL. */
  column: string;
  grantee: string;
  /** Postgres privilege name, e.g. `SELECT`, `EXECUTE`, `TRUNCATE`. */
  privilege: string;
  isGrantable: boolean;
};

/** What the schema directory declares about privileges. */
export type Declarations = {
  /** Privilege statements, in the order the schema files apply them. */
  statements: readonly string[];
  /** Schemas created by the schema files, e.g. `private`, `analytics`. */
  createdSchemas: readonly string[];
  /** Schemas named by an `alter default privileges` declaration. */
  defaultAclSchemas: readonly string[];
  /** Function signatures named by a `revoke ... on function` declaration. */
  revokedFunctionSignatures: readonly string[];
  /**
   * Function signatures whose `grant` or `revoke` declaration names
   * `supabase_auth_admin`. These are the only objects on which that role's
   * privileges are reconciled.
   */
  authAdminFunctionSignatures: readonly string[];
};

const PRIVILEGE_STATEMENT = /^(?:grant|revoke|alter\s+default\s+privileges)\b/i;
const CREATE_SCHEMA =
  /^create\s+schema\s+(?:if\s+not\s+exists\s+)?([a-z_][a-z0-9_$]*)/i;
const DEFAULT_ACL_SCHEMA =
  /^alter\s+default\s+privileges\s+for\s+role\s+[a-z_][a-z0-9_$]*\s+in\s+schema\s+([a-z_][a-z0-9_$]*)/i;
const FUNCTION_REVOKE =
  /^revoke\s+(?:all\s+privileges|all|execute)\s+on\s+function\s+([\s\S]+?)\s+from\s+([\s\S]+)$/i;
const FUNCTION_GRANT =
  /^grant\s+(?:all\s+privileges|all|execute)\s+on\s+function\s+([\s\S]+?)\s+to\s+([\s\S]+)$/i;

/**
 * Collapses the multi-line formatting the SQL formatter gives a long argument
 * list onto one line, so the signature can be handed to `to_regprocedure`.
 *
 * The signature is never compared as text. Postgres resolves it to an OID,
 * which is the only way `public.resource_type` and `resource_type`, or
 * `(uuid,text)` and `( uuid, text )`, reliably compare equal.
 */
function _toOneLine(text: string): string {
  return text.replace(/\s+/gu, " ").trim();
}

/**
 * The one-line signature of a function `grant` or `revoke` whose grantee list
 * names `supabase_auth_admin`, or undefined for any other statement.
 */
function _getAuthAdminFunctionSignature(body: string): string | undefined {
  const [, signature, grantees] =
    FUNCTION_REVOKE.exec(body) ?? FUNCTION_GRANT.exec(body) ?? [];
  if (signature === undefined || grantees === undefined) {
    return undefined;
  }
  // An unquoted role name folds to lower case; a quoted one is exact.
  const isAuthAdminNamed = grantees.split(/[\s,]+/u).some((grantee) => {
    return (
      grantee.toLowerCase() === AUTH_ADMIN_GRANTEE ||
      grantee === `"${AUTH_ADMIN_GRANTEE}"`
    );
  });
  return isAuthAdminNamed ? _toOneLine(signature) : undefined;
}

/**
 * Collects every privilege declaration from already-ordered schema file
 * contents.
 *
 * The caller passes files in the same lexicographic order the Supabase CLI
 * applies them, because a declaration's meaning depends on what ran before it:
 * `00.default_privileges.sql` has to precede the files whose relations it keeps
 * private.
 */
function getDeclarationsFromSchemaFiles(
  orderedFileContents: readonly string[],
): Declarations {
  const statements: string[] = [];
  const createdSchemas: string[] = [];
  const defaultAclSchemas: string[] = [];
  const revokedFunctionSignatures: string[] = [];
  const authAdminFunctionSignatures: string[] = [];

  orderedFileContents.forEach((contents) => {
    splitSqlStatements(contents).forEach(({ body }) => {
      const createSchema = CREATE_SCHEMA.exec(body);
      if (createSchema?.[1] !== undefined) {
        createdSchemas.push(createSchema[1]);
        return;
      }
      if (!PRIVILEGE_STATEMENT.test(body)) {
        return;
      }
      statements.push(body);

      const defaultAcl = DEFAULT_ACL_SCHEMA.exec(body);
      if (defaultAcl?.[1] !== undefined) {
        defaultAclSchemas.push(defaultAcl[1]);
      }
      const functionRevoke = FUNCTION_REVOKE.exec(body);
      if (functionRevoke?.[1] !== undefined) {
        revokedFunctionSignatures.push(_toOneLine(functionRevoke[1]));
      }
      const authAdminFunctionSignature = _getAuthAdminFunctionSignature(body);
      if (authAdminFunctionSignature !== undefined) {
        authAdminFunctionSignatures.push(authAdminFunctionSignature);
      }
    });
  });

  return {
    statements,
    createdSchemas: [...new Set(createdSchemas)],
    defaultAclSchemas: [...new Set(defaultAclSchemas)],
    revokedFunctionSignatures: [...new Set(revokedFunctionSignatures)],
    authAdminFunctionSignatures: [...new Set(authAdminFunctionSignatures)],
  };
}

/**
 * Delimiter for the composite keys below.
 *
 * Deliberately not a space. The fields are joined at fixed arity, so a space
 * happens to be safe for the identifier shapes we produce, but proving that
 * requires reasoning about whether a quoted name's spaces could shift a field
 * boundary. The ASCII unit separator cannot appear in an identifier at all, so
 * the key is unambiguous by construction and nobody has to redo that reasoning.
 *
 * Written as an escape, never as a literal byte. This began life as a literal
 * NUL, which made git classify the whole file as binary and silently stop
 * showing diffs for it.
 */
const KEY_DELIMITER = "\u001f";

function _getAclEntryKey(entry: Readonly<AclEntry>): string {
  return [
    entry.kind,
    entry.object,
    entry.column,
    entry.grantee,
    entry.privilege,
    entry.isGrantable ? "grantable" : "plain",
  ].join(KEY_DELIMITER);
}

function _getObjectKeyString(key: Readonly<PrivilegeObjectKey>): string {
  return [key.kind, key.object, key.column].join(KEY_DELIMITER);
}

/**
 * Objects are emitted grouped by class so a schema grant lands before the
 * relations inside it, and defaults last because they only describe objects
 * that do not exist yet.
 */
const KIND_ORDER: readonly AclKind[] = [
  "schema",
  "relation",
  "column",
  "function",
  "default",
];

/** Public type for reconciliation. */
export type Reconciliation = {
  /** Privileges the database has but the declarations do not grant. */
  surplus: ReadonlyArray<Readonly<AclEntry>>;
  /** Privileges the declarations grant but the database does not have. */
  missing: ReadonlyArray<Readonly<AclEntry>>;
  /** Exact SQL that turns the actual state into the declared state. */
  statements: readonly string[];
};

/**
 * Keys of the functions on which either side holds a `supabase_auth_admin`
 * privilege. The snapshot reports that role only on functions whose schema
 * file names it, so these are exactly the objects whose revoke must name it.
 */
function _getAuthAdminFunctionKeys(
  entries: ReadonlyArray<Readonly<AclEntry>>,
): Set<string> {
  return new Set(
    entries
      .filter((entry) => {
        return (
          entry.kind === "function" && entry.grantee === AUTH_ADMIN_GRANTEE
        );
      })
      .map((entry) => {
        return _getObjectKeyString(entry);
      }),
  );
}

function _getOrderedStatementsForAffectedObjects(
  options: Readonly<{
    affected: ReadonlyMap<string, PrivilegeObjectKey>;
    declared: ReadonlyArray<Readonly<AclEntry>>;
    authAdminFunctionKeys: ReadonlySet<string>;
  }>,
): string[] {
  const { affected, declared, authAdminFunctionKeys } = options;
  return KIND_ORDER.flatMap((kind) => {
    return [...affected.values()]
      .filter(propEq("kind", kind))
      .sort((a, b) => {
        return _getObjectKeyString(a).localeCompare(_getObjectKeyString(b));
      })
      .flatMap((key) => {
        return getStatementsForObject({
          key,
          declaredForObject: declared.filter((entry) => {
            return (
              _getObjectKeyString({
                kind: entry.kind,
                object: entry.object,
                column: entry.column,
              }) === _getObjectKeyString(key)
            );
          }),
          extraRevokeGrantees: authAdminFunctionKeys.has(
            _getObjectKeyString(key),
          )
            ? [AUTH_ADMIN_GRANTEE]
            : [],
        });
      });
  });
}

/**
 * Compares the privileges a database actually has against the privileges the
 * schema declarations produce, and returns the SQL that closes the gap.
 *
 * `isGrantable` is part of the identity of an entry, not a detail: a grant
 * carrying `with grant option` lets its holder widen access further, so it is a
 * different privilege from the same grant without it.
 */
function reconcile(
  options: Readonly<{
    actual: ReadonlyArray<Readonly<AclEntry>>;
    declared: ReadonlyArray<Readonly<AclEntry>>;
  }>,
): Reconciliation {
  const { actual, declared } = options;
  const declaredKeys = new Set(declared.map(_getAclEntryKey));
  const actualKeys = new Set(actual.map(_getAclEntryKey));

  const surplus = actual.filter((entry) => {
    return !declaredKeys.has(_getAclEntryKey(entry));
  });
  const missing = declared.filter((entry) => {
    return !actualKeys.has(_getAclEntryKey(entry));
  });

  const affected = new Map<string, PrivilegeObjectKey>();
  [...surplus, ...missing].forEach((entry) => {
    const key = {
      kind: entry.kind,
      object: entry.object,
      column: entry.column,
    };
    affected.set(_getObjectKeyString(key), key);
  });

  const statements = _getOrderedStatementsForAffectedObjects({
    affected,
    declared,
    authAdminFunctionKeys: _getAuthAdminFunctionKeys([...actual, ...declared]),
  });

  return { surplus, missing, statements };
}

/**
 * Pure decision logic for privilege reconciliation.
 *
 * This module answers two questions and touches no database:
 *
 * 1. Which statements in `supabase/schemas/` are privilege declarations, and
 *    which schemas do they govern?
 * 2. Given the privileges a database actually has and the privileges the
 *    declarations produce, what is the exact SQL that closes the gap?
 *
 * The database work (snapshotting, the throwaway replay, applying nothing)
 * lives
 * in `reconcile-privileges.main.ts`.
 */
export const PrivilegeReconciliation = {
  /** Returns declarations from schema files. */
  getDeclarationsFromSchemaFiles,
  /** Reconcile exposed by `PrivilegeReconciliation`. */
  reconcile,
} as const;
