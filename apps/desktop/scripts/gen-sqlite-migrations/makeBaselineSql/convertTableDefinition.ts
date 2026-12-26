import { maskSql } from "./maskSql";

/** The SQLite form of one Postgres `create table` statement. */
export type SqliteTable = {
  /** The `CREATE TABLE` statement, without foreign keys or checks. */
  createTable: string;

  /** One `CREATE UNIQUE INDEX` per unique constraint of the table. */
  uniqueIndexes: string[];
};

type ConvertContext = {
  table: string;
  enumNames: ReadonlySet<string>;
  atoms: readonly string[];
};

type Column = {
  name: string;
  type: string;
  isArray: boolean;
  isNotNull: boolean;
  isPrimaryKey: boolean;
  isUnique: boolean;
  defaultSql?: string;
  generatedSql?: string;
};

type ColumnInput = Readonly<{ column: Column; context: ConvertContext }>;

type ItemInput = Readonly<{ item: string; context: ConvertContext }>;

type ConvertedItem = { definition?: string; uniqueIndex?: string };

type Clause = {
  pattern: RegExp;
  apply: (input: ColumnInput & { match: RegExpExecArray }) => Column;
};

const _SQLITE_TYPES: Readonly<Record<string, string>> = {
  uuid: "UUID",
  text: "TEXT",
  timestamptz: "TIMESTAMPTZ",
  "timestamp with time zone": "TIMESTAMPTZ",
  boolean: "INTEGER",
  smallint: "INTEGER",
  integer: "INTEGER",
  bigint: "INTEGER",
  numeric: "REAL",
  "double precision": "REAL",
  jsonb: "JSONB",
};

// Functions SQLite cannot call. Rows arrive with these values already set.
const _DROPPED_DEFAULT_FUNCTIONS = ["gen_random_uuid", "auth.uid"];

const _ESCAPES: Readonly<Record<string, string>> = {
  n: "\n",
  t: "\t",
  "\\": "\\",
  "'": "''",
};

const _LITERAL_CAST_PATTERN =
  /('(?:''|[^'])*')\s*::\s*(?:[a-z_]+\.)?[a-z0-9_]+(?:\[\])?/gi;

/**
 * Rewrites the parts of a Postgres expression that SQLite reads differently:
 * casts on string literals, which SQLite would evaluate as a number for an
 * enum type, and the `public.` schema prefix.
 */
export function toSqliteExpression(sql: string): string {
  return sql
    .replace(_LITERAL_CAST_PATTERN, "$1")
    .replace(/\bpublic\s*\./gi, "");
}

function _fail(
  options: Readonly<{ context: ConvertContext; problem: string }>,
): never {
  const { context, problem } = options;
  throw new Error(`Cannot mirror table "${context.table}": ${problem}`);
}

function _toSqliteStringDefault(
  options: ColumnInput & Readonly<{ literal: string }>,
): string {
  const { literal, column, context } = options;
  if (column.isArray) {
    // The mirror stores arrays as JSON text.
    return literal === "'{}'"
      ? "'[]'"
      : _fail({ context, problem: `array default ${literal}` });
  }
  if (!/^e'/i.test(literal)) {
    return literal;
  }
  const body = literal.slice(2, -1).replace(/\\(.)/g, (_, escape: string) => {
    return (
      _ESCAPES[escape] ??
      _fail({ context, problem: `string escape \\${escape}` })
    );
  });
  return `'${body}'`;
}

function _applyDefault(
  options: ColumnInput & Readonly<{ value: string }>,
): Column {
  const { column, value, context } = options;
  const literal = /^§ ?(\d+)/.exec(value);
  if (literal) {
    const atom = context.atoms[Number(literal[1])]!;
    return {
      ...column,
      defaultSql: _toSqliteStringDefault({ literal: atom, column, context }),
    };
  }
  if (/^(-?\d+(\.\d+)?|true|false|null)$/i.test(value)) {
    return { ...column, defaultSql: value.toUpperCase() };
  }
  const functionName = value.split(" ")[0]!.toLowerCase();
  if (functionName === "now") {
    return { ...column, defaultSql: "CURRENT_TIMESTAMP" };
  }
  return _DROPPED_DEFAULT_FUNCTIONS.includes(functionName)
    ? column
    : _fail({ context, problem: `default ${functionName}` });
}

function _keepColumn({ column }: ColumnInput): Column {
  return column;
}

const _CLAUSES: readonly Clause[] = [
  { pattern: /^constraint \w+/i, apply: _keepColumn },
  {
    pattern: /^not null\b/i,
    apply: ({ column }) => {
      return { ...column, isNotNull: true };
    },
  },
  { pattern: /^null\b/i, apply: _keepColumn },
  {
    pattern: /^primary key\b/i,
    apply: ({ column }) => {
      return { ...column, isPrimaryKey: true, isNotNull: true };
    },
  },
  {
    pattern: /^unique\b/i,
    apply: ({ column }) => {
      return { ...column, isUnique: true };
    },
  },
  { pattern: /^check § ?\d+/i, apply: _keepColumn },
  {
    pattern:
      /^references [\w.]+(?: § ?\d+)?(?: on (?:delete|update) (?:cascade|restrict|no action|set null|set default)(?: § ?\d+)?)*(?: (?:not )?deferrable)?(?: initially (?:deferred|immediate))?/i,
    apply: _keepColumn,
  },
  {
    pattern: /^generated always as § ?(\d+) stored\b/i,
    apply: ({ column, match, context }) => {
      return {
        ...column,
        generatedSql: toSqliteExpression(context.atoms[Number(match[1])]!),
      };
    },
  },
  {
    pattern:
      /^default (§ ?\d+(?: ?:: ?[\w.]+(?:\[\])?)?|-?\d+(?:\.\d+)?|true\b|false\b|null\b|[a-z_][\w.]* § ?\d+)/i,
    apply: ({ column, match, context }) => {
      return _applyDefault({ column, value: match[1]!, context });
    },
  },
];

function _applyClauses(
  options: ColumnInput & Readonly<{ clauses: string }>,
): Column {
  const { column, clauses, context } = options;
  if (clauses === "") {
    return column;
  }
  const clause = _CLAUSES.find((candidate) => {
    return candidate.pattern.test(clauses);
  });
  if (!clause) {
    _fail({
      context,
      problem: `column "${column.name}" clause "${clauses}"`,
    });
  }
  const match = clause.pattern.exec(clauses)!;
  return _applyClauses({
    column: clause.apply({ column, match, context }),
    clauses: clauses.slice(match[0].length).trim(),
    context,
  });
}

function _toSqliteType(
  options: Readonly<{ type: string; context: ConvertContext }>,
): string {
  const { type, context } = options;
  if (type.endsWith("[]")) {
    return "TEXT";
  }
  const name = type.replace(/^public\./, "").replace(/ § ?\d+$/, "");
  if (context.enumNames.has(name)) {
    return "TEXT";
  }
  return (
    _SQLITE_TYPES[name] ?? _fail({ context, problem: `column type "${type}"` })
  );
}

function _uniqueIndex(
  options: Readonly<{ table: string; name?: string; columns: string[] }>,
): string {
  const { table, columns } = options;
  // The name Postgres gives an unnamed unique constraint.
  const name = options.name ?? `${table}_${columns.join("_")}_key`;
  return `CREATE UNIQUE INDEX "${name}" ON "${table}" ("${columns.join('", "')}");`;
}

function _toColumnDefinition(column: Column): string {
  return [
    `"${column.name}"`,
    column.type,
    column.isNotNull ? "NOT NULL" : "",
    column.isPrimaryKey ? "PRIMARY KEY" : "",
    column.defaultSql === undefined ? "" : `DEFAULT ${column.defaultSql}`,
    column.generatedSql === undefined
      ? ""
      : `GENERATED ALWAYS AS ${column.generatedSql} STORED`,
  ]
    .filter(Boolean)
    .join(" ");
}

function _convertColumn({ item, context }: ItemInput): ConvertedItem {
  const match =
    /^"?(\w+)"? ((?:public\.)?\w+(?: precision| with(?:out)? time zone| varying)?(?: § ?\d+)?(?: ?\[\])?)(.*)$/i.exec(
      item,
    );
  if (!match) {
    _fail({ context, problem: `column definition "${item}"` });
  }
  const [, name, declaredType, clauses] = match;
  const type = declaredType!.toLowerCase().replace(" []", "[]");
  // A `tsvector` column only serves Postgres full-text search.
  if (type === "tsvector") {
    return {};
  }
  const column = _applyClauses({
    column: {
      name: name!,
      type: _toSqliteType({ type, context }),
      isArray: type.endsWith("[]"),
      isNotNull: false,
      isPrimaryKey: false,
      isUnique: false,
    },
    clauses: clauses!.trim(),
    context,
  });
  return {
    definition: _toColumnDefinition(column),
    uniqueIndex: column.isUnique
      ? _uniqueIndex({ table: context.table, columns: [column.name] })
      : undefined,
  };
}

function _readColumnList(group: string): string[] {
  return group
    .slice(1, -1)
    .split(",")
    .map((column) => {
      return column.trim().replaceAll('"', "");
    });
}

function _convertItem({ item, context }: ItemInput): ConvertedItem {
  const key = /^(?:constraint (\w+) )?(primary key|unique) § ?(\d+)$/i.exec(
    item,
  );
  if (key) {
    const [, name, kind, atomIndex] = key;
    const columns = _readColumnList(context.atoms[Number(atomIndex)]!);
    return kind!.toLowerCase() === "unique"
      ? {
          uniqueIndex: _uniqueIndex({ table: context.table, name, columns }),
        }
      : { definition: `PRIMARY KEY ("${columns.join('", "')}")` };
  }
  // The mirror only receives rows Postgres has already validated.
  if (/^(?:constraint \w+ )?(?:foreign key|check)\b/i.test(item)) {
    return {};
  }
  if (/^(?:constraint|exclude|like)\b/i.test(item)) {
    return _fail({ context, problem: `table constraint "${item}"` });
  }
  return _convertColumn({ item, context });
}

/**
 * Converts the parenthesised body of a Postgres `create table` statement to
 * a SQLite table. Throws on any type, default, or constraint it has no SQLite
 * form for, so a schema change cannot reach the mirror half converted.
 *
 * Called by `makeBaselineSql` for each mirrored table.
 */
export function convertTableDefinition(
  options: Readonly<{
    table: string;
    body: string;
    enumNames: ReadonlySet<string>;
  }>,
): SqliteTable {
  const { table, body, enumNames } = options;
  const { text, atoms } = maskSql(body.slice(1, -1));
  const context = { table, enumNames, atoms };
  const items = text.split(",").map((item) => {
    return _convertItem({ item: item.trim(), context });
  });
  const definitions = items.flatMap((item) => {
    return item.definition ?? [];
  });
  return {
    createTable: `CREATE TABLE "${table}" (\n  ${definitions.join(",\n  ")}\n);`,
    uniqueIndexes: items.flatMap((item) => {
      return item.uniqueIndex ?? [];
    }),
  };
}
