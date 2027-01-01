import { maskSql } from "../makeBaselineSql/maskSql.ts";
import { splitSqlStatements } from "../splitSqlStatements/splitSqlStatements.ts";
import { applySchemaGrant } from "./applySchemaGrant.ts";
import type { Grants, RelationGrants } from "./applySchemaGrant.ts";
import type {
  SchemaColumn,
  SchemaFacts,
  SchemaForeignKey,
  SchemaRelation,
} from "@avandar/sync";

type ItemContext = { item: string; atoms: string[]; table: SchemaRelation };
const TARGET = '(?:"?(\\w+)"?\\.)?"?(\\w+)"?';
// The shared trigger function, which writes the time of an update to this column.
const CHANGE_TIME_FUNCTION = "util__set_updated_at";
const CHANGE_TIME_COLUMN = "updated_at";

function _list(group: string): string[] {
  return group
    .slice(1, -1)
    .split(",")
    .map((item) => {
      return item.trim().replaceAll('"', "");
    });
}

function _restore({
  text,
  atoms,
}: {
  text: string;
  atoms: readonly string[];
}): string {
  return text
    .replace(/§ ?(\d+)/g, (_match, index: string) => {
      return atoms[Number(index)]!;
    })
    .replace(/\s+\(/g, "(")
    .trim();
}

function _foreignKey({
  text,
  atoms,
  columns,
}: {
  text: string;
  atoms: string[];
  columns?: string[];
}): SchemaForeignKey {
  const match = new RegExp(
    `^(?:foreign key § ?(\\d+) )?references ${TARGET}(?: § ?(\\d+))?(.*)$`,
    "i",
  ).exec(text);
  if (!match) {
    throw new Error(
      "Unsupported SQL foreign key. Teach readSchemaFacts its syntax.",
    );
  }
  const suffix = match[5]!;
  return {
    columns: columns ?? _list(atoms[Number(match[1])]!),
    schema: match[2] ?? "public",
    table: match[3]!,
    references: match[4] ? _list(atoms[Number(match[4])]!) : ["id"],
    onDelete:
      /on delete (cascade|restrict|no action|set null|set default)/i
        .exec(suffix)?.[1]
        ?.toLowerCase() ?? "no action",
    onUpdate:
      /on update (cascade|restrict|no action|set null|set default)/i
        .exec(suffix)?.[1]
        ?.toLowerCase() ?? "no action",
  };
}

function _applyColumnConstraints({
  clauses,
  atoms,
  table,
  column,
}: {
  clauses: string;
  atoms: string[];
  table: SchemaRelation;
  column: SchemaColumn;
}): void {
  if (/\bprimary key\b/i.test(clauses)) {
    table.primaryKey.push(column.name);
  }
  if (/\bunique\b/i.test(clauses)) {
    table.uniqueKeys.push([column.name]);
  }
  const reference = /\breferences .*/i.exec(clauses);
  if (reference) {
    table.foreignKeys.push(
      _foreignKey({ text: reference[0], atoms, columns: [column.name] }),
    );
  }
}

function _readColumn({ item, atoms, table }: ItemContext): void {
  const parsed =
    /^"?(\w+)"? ((?:public\.)?\w+(?: precision| with(?:out)? time zone| varying)?(?: § ?\d+)?(?: ?\[\])?)(.*)$/i.exec(
      item,
    );
  if (!parsed || /^(constraint|exclude|like)$/i.test(parsed[1]!)) {
    throw new Error(
      `Unsupported SQL column in ${table.name}. Teach readSchemaFacts this declaration.`,
    );
  }
  const [, columnName, declaredType, clauses = ""] = parsed;
  const name = columnName!;
  const type = _restore({ text: declaredType!, atoms })
    .toLowerCase()
    .replace(" []", "[]");
  const nullable = !/\b(?:not null|primary key)\b/i.test(clauses);
  const defaultMatch =
    /\bdefault (.*?)(?= (?:not null|null|primary key|unique|references|check|constraint|generated)\b|$)/i.exec(
      clauses,
    );
  const generated = /\bgenerated always as § ?(\d+) stored\b/i.exec(clauses);
  const column: SchemaColumn = {
    name,
    type,
    nullable,
    ...(defaultMatch
      ? { defaultSql: _restore({ text: defaultMatch[1]!, atoms }) }
      : {}),
    ...(generated
      ? { generatedSql: atoms[Number(generated[1])]!.slice(1, -1).trim() }
      : {}),
  };
  _applyColumnConstraints({ clauses, atoms, table, column });
  table.columns.push(column);
}

function _addTableItem(context: ItemContext): void {
  const { item, atoms, table } = context;
  const key = /^(primary key|unique)(?: nulls not distinct)? § ?(\d+)$/i.exec(
    item,
  );
  if (key) {
    const columns = _list(atoms[Number(key[2])]!);
    if (key[1]!.toLowerCase() === "primary key") {
      table.primaryKey = columns;
    } else {
      table.uniqueKeys.push(columns);
    }
    return;
  }
  if (/^foreign key /i.test(item)) {
    table.foreignKeys.push(_foreignKey({ text: item, atoms }));
  } else if (!/^check /i.test(item)) {
    _readColumn(context);
  }
}

function _table({
  name,
  body,
}: {
  name: string;
  body: string;
}): SchemaRelation {
  const table: SchemaRelation = {
    name,
    columns: [],
    primaryKey: [],
    uniqueKeys: [],
    foreignKeys: [],
    grants: { select: [], insert: [], update: [], delete: false },
    changeTimeColumn: null,
  };
  const { text, atoms } = maskSql(body.slice(1, -1));
  text.split(",").forEach((raw) => {
    _addTableItem({
      table,
      atoms,
      item: raw.trim().replace(/^constraint "?\w+"? /i, ""),
    });
  });
  table.columns.forEach((column) => {
    if (table.primaryKey.includes(column.name)) {
      column.nullable = false;
    }
  });
  return table;
}

function _readDeclaration({
  sql,
  facts,
}: {
  sql: string;
  facts: SchemaFacts;
}): void {
  const { text, atoms } = maskSql(sql);
  const table = new RegExp(
    `^create table (?:if not exists )?${TARGET} § ?(\\d+)$`,
    "i",
  ).exec(text);
  const enumeration = new RegExp(
    `^create type ${TARGET} as enum § ?(\\d+)$`,
    "i",
  ).exec(text);
  if (enumeration && (!enumeration[1] || enumeration[1] === "public")) {
    const values = _list(atoms[Number(enumeration[3])]!).map((value) => {
      return value.slice(1, -1).replaceAll("''", "'");
    });
    Object.defineProperty(facts.enums, enumeration[2]!, {
      value: values,
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  if (table && (!table[1] || table[1] === "public")) {
    if (
      facts.tables.some((entry) => {
        return entry.name === table[2];
      })
    ) {
      throw new Error(`Duplicate SQL table ${table[2]}. Keep one declaration.`);
    }
    facts.tables.push(
      _table({ name: table[2]!, body: atoms[Number(table[3])]! }),
    );
  }
}

function _readAlter({
  text,
  atoms,
  facts,
}: {
  text: string;
  atoms: string[];
  facts: SchemaFacts;
}): void {
  const alter = new RegExp(`^alter table (?:only )?${TARGET} (.*)$`, "i").exec(
    text,
  );
  if (!alter || (alter[1] && alter[1] !== "public")) {
    return;
  }
  const table = facts.tables.find((entry) => {
    return entry.name === alter[2];
  });
  if (!table) {
    throw new Error(`Unknown SQL table ${alter[2]} in ALTER TABLE.`);
  }
  const clause = alter[3]!;
  if (/^add (?:constraint \w+ )?foreign key /i.test(clause)) {
    table.foreignKeys.push(
      _foreignKey({
        text: clause.replace(/^add (?:constraint \w+ )?/i, ""),
        atoms,
      }),
    );
  } else if (
    !/^(?:enable|disable|force|no force) row level security$/i.test(clause) &&
    !/^add constraint \w+ check /i.test(clause)
  ) {
    throw new Error(
      `Unsupported SQL alteration on ${table.name}. Teach readSchemaFacts this declaration.`,
    );
  }
}

function _readTrigger({
  text,
  facts,
}: {
  text: string;
  facts: SchemaFacts;
}): void {
  const trigger = new RegExp(
    `^create (?:or replace )?trigger \\S+ before .*?\\bupdate\\b.*? on ${TARGET} .*\\bexecute (?:function|procedure) (?:public\\.)?${CHANGE_TIME_FUNCTION}\\b`,
    "i",
  ).exec(text);
  const table = facts.tables.find((entry) => {
    return entry.name === trigger?.[2];
  });
  if (table && (!trigger?.[1] || trigger[1] === "public")) {
    table.changeTimeColumn = CHANGE_TIME_COLUMN;
  }
}

function _columnsGranted({
  table,
  access,
  privilege,
}: {
  table: SchemaRelation;
  access: readonly Grants[];
  privilege: "select" | "insert" | "update";
}): string[] {
  return table.columns
    .filter((column) => {
      return access.some((grants) => {
        return (
          grants.table.has(privilege) ||
          grants.columns[privilege].has(column.name)
        );
      });
    })
    .map((column) => {
      return column.name;
    })
    .sort();
}

function _finishTable({
  table,
  access,
}: {
  table: SchemaRelation;
  access: readonly Grants[];
}): void {
  table.grants = {
    select: _columnsGranted({ table, access, privilege: "select" }),
    insert: _columnsGranted({ table, access, privilege: "insert" }),
    update: _columnsGranted({ table, access, privilege: "update" }),
    delete: access.some((grants) => {
      return grants.table.has("delete");
    }),
  };
  table.columns.sort((a, b) => {
    return a.name.localeCompare(b.name);
  });
  table.uniqueKeys.sort((a, b) => {
    return a.join(",").localeCompare(b.join(","));
  });
  table.foreignKeys.sort((a, b) => {
    return a.columns.join(",").localeCompare(b.columns.join(","));
  });
}

/**
 * Reads checked-in Postgres definitions and authenticated grants for catalog
 * generation. It never connects to a database or evaluates defaults.
 */
export function readSchemaFacts(schemaFiles: readonly string[]): SchemaFacts {
  const statements = schemaFiles.flatMap(splitSqlStatements);
  const facts: SchemaFacts = { tables: [], views: [], enums: {} };
  const grants = new Map<string, RelationGrants>();
  statements.forEach((sql) => {
    _readDeclaration({ sql, facts });
  });
  statements.forEach((sql) => {
    const { text, atoms } = maskSql(sql);
    _readAlter({ text, atoms, facts });
    _readTrigger({ text, facts });
    if (/^(?:grant|revoke) /i.test(text)) {
      applySchemaGrant({ text, atoms, facts, grants });
    }
  });
  facts.tables.forEach((table) => {
    const access = grants.get(table.name);
    _finishTable({ table, access: access ? Object.values(access) : [] });
  });
  facts.tables.sort((a, b) => {
    return a.name.localeCompare(b.name);
  });
  return facts;
}
