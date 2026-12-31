import { valEq } from "@utils/guards/hofs/valEq.ts";
import type { SchemaFacts, SchemaRelation } from "@avandar/sync";

const PRIVILEGES = ["select", "insert", "update", "delete"] as const;
type Privilege = (typeof PRIVILEGES)[number];
type Grantee = "authenticated" | "public";
/** One grantee's table and column privileges for readSchemaFacts. */
export type Grants = {
  table: Set<Privilege>;
  columns: Record<"select" | "insert" | "update", Set<string>>;
};
/** Grants kept separate until readSchemaFacts computes effective privileges. */
export type RelationGrants = Record<Grantee, Grants>;
const TARGET = '(?:("\\w+"|\\w+)\\.)?("\\w+"|\\w+)';
type PrivilegeOptions = {
  privilege: string;
  atoms: string[];
  access: Grants;
  table: SchemaRelation;
  granting: boolean;
};

function _identifier(token: string): string {
  return token.startsWith('"') ? token.slice(1, -1) : token.toLowerCase();
}

function _list(group: string): string[] {
  return group
    .slice(1, -1)
    .split(",")
    .map((item) => {
      return _identifier(item.trim());
    });
}

function _grantees({
  roles,
  name,
}: {
  roles: string;
  name: string;
}): Grantee[] {
  const result: Grantee[] = [];
  roles.split(",").forEach((item) => {
    const role = item.trim();
    if (!/^(?:[a-z_][\w$]*|"[\w$]+")$/i.test(role)) {
      throw new Error(
        `Unreadable grant on ${name}. Teach readSchemaFacts the grantee syntax in ${roles}.`,
      );
    }
    const grantee = _identifier(role);
    if (grantee === "authenticated" || grantee === "public") {
      result.push(grantee);
    }
  });
  return result;
}

function _grantTarget(text: string):
  | {
      granting: boolean;
      privileges: string;
      name: string;
      grantees: Grantee[];
    }
  | undefined {
  const match = new RegExp(
    `^(grant|revoke) (.*?) on (?:table )?${TARGET} (to|from) (.*)$`,
    "i",
  ).exec(text);
  if (
    !match ||
    (match[1]!.toLowerCase() === "grant") !== (match[5]!.toLowerCase() === "to")
  ) {
    throw new Error(
      "Unreadable SQL grant. Teach readSchemaFacts its syntax before generating a catalog.",
    );
  }
  const [, action, privileges, schema, relation, , roles] = match;
  if (schema && _identifier(schema) !== "public") {
    return undefined;
  }
  const name = _identifier(relation!);
  const granting = action!.toLowerCase() === "grant";
  const grantees = _grantees({
    roles: granting ? roles! : roles!.replace(/ restrict$/i, ""),
    name,
  });
  return grantees.length === 0
    ? undefined
    : { granting, privileges: privileges!, name, grantees };
}

function _applyColumns({
  columns,
  table,
  target,
  granting,
}: {
  columns: string[];
  table: SchemaRelation;
  target: Set<string>;
  granting: boolean;
}): void {
  columns.forEach((column) => {
    if (
      !table.columns.some((entry) => {
        return entry.name === column;
      })
    ) {
      throw new Error(
        `Unknown grant column ${table.name}.${column}. Align the grant with its declaration.`,
      );
    }
    if (granting) {
      target.add(column);
    } else {
      target.delete(column);
    }
  });
}

function _applyTablePrivilege({
  permission,
  access,
  granting,
}: {
  permission: Privilege;
  access: Grants;
  granting: boolean;
}): void {
  if (granting) {
    access.table.add(permission);
  } else {
    access.table.delete(permission);
    // A table revoke also removes that grantee's matching column grants.
    if (permission !== "delete") {
      access.columns[permission].clear();
    }
  }
}

function _applyPrivilege({
  privilege,
  atoms,
  access,
  table,
  granting,
}: PrivilegeOptions): void {
  const acceptedPrivileges = [
    ...PRIVILEGES,
    "all(?: privileges)?",
    "references",
    "trigger",
    "truncate",
  ].join("|");
  const parsed = new RegExp(
    `^(${acceptedPrivileges})(?: § ?(\\d+))?$`,
    "i",
  ).exec(privilege.trim());
  if (!parsed) {
    throw new Error(
      `Unreadable grant on ${table.name}. Teach readSchemaFacts its privilege syntax.`,
    );
  }
  const kind = parsed[1]!.toLowerCase();
  const kinds = kind.startsWith("all")
    ? PRIVILEGES
    : PRIVILEGES.filter(valEq(kind));
  const columns =
    parsed[2] === undefined ? undefined : _list(atoms[Number(parsed[2])]!);
  kinds.forEach((permission) => {
    if (!columns) {
      _applyTablePrivilege({ permission, access, granting });
    } else if (permission !== "delete") {
      _applyColumns({
        columns,
        table,
        target: access.columns[permission],
        granting,
      });
    }
  });
}

function _emptyGrants(): Grants {
  return {
    table: new Set(),
    columns: { select: new Set(), insert: new Set(), update: new Set() },
  };
}

type ApplyGrantPrivilegesOptions = {
  privileges: string;
  grantees: Grantee[];
  atoms: string[];
  table: SchemaRelation;
  access: RelationGrants;
  granting: boolean;
};

function _applyGrantPrivileges({
  privileges,
  grantees,
  atoms,
  table,
  access,
  granting,
}: ApplyGrantPrivilegesOptions): void {
  privileges.split(",").forEach((privilege) => {
    grantees.forEach((grantee) => {
      _applyPrivilege({
        privilege,
        atoms,
        table,
        access: access[grantee],
        granting,
      });
    });
  });
}

/** Applies one SQL grant or revoke to each relevant role in readSchemaFacts. */
export function applySchemaGrant({
  text,
  atoms,
  facts,
  grants,
}: {
  text: string;
  atoms: string[];
  facts: SchemaFacts;
  grants: Map<string, RelationGrants>;
}): void {
  if (
    / on (?:function|procedure|schema|sequence|type|language|database) /i.test(
      text,
    )
  ) {
    return;
  }
  const target = _grantTarget(text);
  if (!target) {
    return;
  }
  const { granting, privileges, name, grantees } = target;
  const table = facts.tables.find((entry) => {
    return entry.name === name;
  });
  if (!table) {
    throw new Error(
      `Unreadable grant on unknown relation ${name}. Declare its SQL schema.`,
    );
  }
  const access = grants.get(name) ?? {
    public: _emptyGrants(),
    authenticated: _emptyGrants(),
  };
  grants.set(name, access);
  _applyGrantPrivileges({
    privileges,
    grantees,
    atoms,
    table,
    access,
    granting,
  });
}
