import type { SchemaFacts, SchemaRelation } from "@avandar/sync";

type Privilege = "select" | "insert" | "update" | "delete";
/** Mutable grants accumulated by readSchemaFacts. */
export type Grants = {
  table: Set<Privilege>;
  columns: Record<"select" | "insert" | "update", Set<string>>;
};
type ReadContext = { facts: SchemaFacts; grants: Map<string, Grants> };
const PRIVILEGES: Privilege[] = ["select", "insert", "update", "delete"];
const TARGET = '(?:"?(\\w+)"?\\.)?"?(\\w+)"?';
type PrivilegeOptions = {
  privilege: string;
  atoms: string[];
  access: Grants;
  table: SchemaRelation;
  granting: boolean;
};

function _list(group: string): string[] {
  return group
    .slice(1, -1)
    .split(",")
    .map((item) => {
      return item.trim().replaceAll('"', "");
    });
}
function _grantTarget(
  text: string,
): { action: string; privileges: string; name: string } | undefined {
  const match = new RegExp(
    `^(grant|revoke) (.*?) on (?:table )?${TARGET} (?:to|from) (.*)$`,
    "i",
  ).exec(text);
  if (!match) {
    throw new Error(
      "Unreadable SQL grant. Teach readSchemaFacts its syntax before generating a catalog.",
    );
  }
  const [, action, privileges, schema, name, roles] = match;
  if (schema && schema !== "public") {
    return undefined;
  }
  if (
    !roles!.split(",").some((role) => {
      return ["authenticated", "public"].includes(role.trim().toLowerCase());
    })
  ) {
    return undefined;
  }
  return { action: action!, privileges: privileges!, name: name! };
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

type ApplyPrivilegeOptions = {
  privilege: string;
  atoms: string[];
  access: Grants;
  table: SchemaRelation;
  granting: boolean;
};

function _applyPrivilege({
  privilege,
  atoms,
  access,
  table,
  granting,
}: PrivilegeOptions): void {
  const parsed =
    /^(select|insert|update|delete|all(?: privileges)?|references|trigger|truncate)(?: § ?(\d+))?$/i.exec(
      privilege.trim(),
    );
  if (!parsed) {
    throw new Error(
      `Unreadable grant on ${table.name}. Teach readSchemaFacts its privilege syntax.`,
    );
  }
  const kind = parsed[1]!.toLowerCase();
  const kinds = kind.startsWith("all")
    ? PRIVILEGES
    : PRIVILEGES.filter((candidate) => {
        return candidate === kind;
      });
  const columns =
    parsed[2] === undefined ? undefined : _list(atoms[Number(parsed[2])]!);
  kinds.forEach((permission) => {
    if (!columns) {
      if (granting) {
        access.table.add(permission);
      } else {
        access.table.delete(permission);
      }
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

/** Applies one SQL grant or revoke to authenticated relation privileges. */
export function applySchemaGrant({
  text,
  atoms,
  facts,
  grants,
}: ReadContext & { text: string; atoms: string[] }): void {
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
  const { action, privileges, name } = target;
  const table = facts.tables.find((entry) => {
    return entry.name === name;
  });
  if (!table) {
    throw new Error(
      `Unreadable grant on unknown relation ${name}. Declare its SQL schema.`,
    );
  }
  const access = grants.get(name!) ?? {
    table: new Set<Privilege>(),
    columns: {
      select: new Set<string>(),
      insert: new Set<string>(),
      update: new Set<string>(),
    },
  };
  grants.set(name!, access);
  privileges!.split(",").forEach((privilege) => {
    _applyPrivilege({
      privilege,
      atoms,
      table,
      access,
      granting: action!.toLowerCase() === "grant",
    });
  });
}
