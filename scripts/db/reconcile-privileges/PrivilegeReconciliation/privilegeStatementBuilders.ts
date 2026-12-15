import type { AclEntry, AclKind } from "./PrivilegeReconciliation";

/** Everything a `revoke all privileges` has to name to be absolute. */
const ALL_GRANTEES = "public, anon, authenticated, service_role";

/** Identifies a single database object or column whose ACL is reconciled. */
export type PrivilegeObjectKey = {
  kind: AclKind;
  object: string;
  column: string;
};

function _getDefaultAclParts(object: string): {
  schema: string;
  objectClass: string;
} {
  const [schema = "", objectType = ""] = object.split("|");
  const objectClass =
    objectType === "r"
      ? "tables"
      : objectType === "S"
        ? "sequences"
        : objectType === "f"
          ? "functions"
          : objectType === "T"
            ? "types"
            : "";
  return { schema, objectClass };
}

/**
 * `revoke all privileges ... from every Data API grantee` for one object,
 * plus any extra grantee whose privileges on it are also managed.
 */
function _getAbsoluteRevoke(
  options: Readonly<{
    key: Readonly<PrivilegeObjectKey>;
    extraRevokeGrantees: readonly string[];
  }>,
): string | undefined {
  const { key, extraRevokeGrantees } = options;
  const revokedGrantees = [ALL_GRANTEES, ...extraRevokeGrantees].join(", ");
  switch (key.kind) {
    case "relation":
      return `revoke all privileges on table ${key.object} from ${revokedGrantees};`;
    case "column":
      return `revoke all privileges (${key.column}) on table ${key.object} from ${revokedGrantees};`;
    case "function":
      return `revoke all privileges on function ${key.object} from ${revokedGrantees};`;
    case "schema":
      return `revoke all privileges on schema ${key.object} from ${revokedGrantees};`;
    case "default": {
      const { schema, objectClass } = _getDefaultAclParts(key.object);
      if (schema === "" || objectClass === "") {
        return undefined;
      }
      return (
        `alter default privileges for role postgres in schema ${schema} ` +
        `revoke all privileges on ${objectClass} from ${revokedGrantees};`
      );
    }
    default:
      return undefined;
  }
}

/** `PUBLIC` is a keyword in a grant; a role name has to be quoted. */
function _formatGrantee(grantee: string): string {
  return grantee === "PUBLIC" ? "public" : `"${grantee}"`;
}

function _getGrant(
  options: Readonly<{
    key: Readonly<PrivilegeObjectKey>;
    grantee: string;
    privileges: readonly string[];
  }>,
): string | undefined {
  const { key, grantee, privileges } = options;
  const list = [...privileges].sort().join(", ");
  const to = `to ${_formatGrantee(grantee)}`;
  switch (key.kind) {
    case "relation":
      return `grant ${list} on table ${key.object} ${to};`;
    case "column":
      return `grant ${list} (${key.column}) on table ${key.object} ${to};`;
    case "function":
      return `grant ${list} on function ${key.object} ${to};`;
    case "schema":
      return `grant ${list} on schema ${key.object} ${to};`;
    case "default": {
      const { schema, objectClass } = _getDefaultAclParts(key.object);
      if (schema === "" || objectClass === "") {
        return undefined;
      }
      return (
        `alter default privileges for role postgres in schema ${schema} ` +
        `grant ${list} on ${objectClass} ${to};`
      );
    }
    default:
      return undefined;
  }
}

/**
 * Builds revoke-all and per-grantee grant SQL statements for one object.
 *
 * `extraRevokeGrantees` names roles outside the Data API grantees whose
 * privileges on this object are managed too, so the revoke stays absolute for
 * them. `reconcile` passes `supabase_auth_admin` for a function whose schema
 * file names that role, and nothing for every other object.
 */
export function getStatementsForObject(
  options: Readonly<{
    key: Readonly<PrivilegeObjectKey>;
    declaredForObject: ReadonlyArray<Readonly<AclEntry>>;
    extraRevokeGrantees: readonly string[];
  }>,
): string[] {
  const { key, declaredForObject, extraRevokeGrantees } = options;
  const revoke = _getAbsoluteRevoke({ key, extraRevokeGrantees });
  if (revoke === undefined) {
    return [];
  }

  const byGrantee = new Map<string, string[]>();
  declaredForObject.forEach((entry) => {
    const existing = byGrantee.get(entry.grantee);
    if (existing === undefined) {
      byGrantee.set(entry.grantee, [entry.privilege]);
      return;
    }
    existing.push(entry.privilege);
  });

  return [
    revoke,
    ...[...byGrantee.keys()]
      .sort()
      .map((grantee) => {
        return _getGrant({
          key,
          grantee,
          privileges: byGrantee.get(grantee) ?? [],
        });
      })
      .filter((statement): statement is string => {
        return statement !== undefined;
      }),
  ];
}
