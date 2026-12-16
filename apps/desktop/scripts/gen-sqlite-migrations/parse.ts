/*
 * Statement parsing for the Postgres -> SQLite migration generator.
 *
 * Three concerns live here:
 *   1. Splitting a `.sql` blob into individual statements (via
 *      `extractStatements`), with dollar-quoting and string-literal
 *      awareness so semicolons inside PL/pgSQL function bodies do not
 *      split.
 *   2. Classifying each statement by its leading keyword
 *      (`classifyStatement`) into `schema-shape` / `drop` / `unknown`.
 *   3. Pulling out the primary table the statement acts on and any FK
 *      references it carries, for downstream partition decisions.
 */

import type { FkReference, Statement, StatementKind } from "./types";

/**
 * Split a raw SQL blob into statements and enrich each with the
 * metadata `partitionStatements` needs. The parser strips line / block
 * comments, splits on unquoted semicolons, then classifies and
 * inspects each statement.
 *
 * @param raw - Contents of a `supabase/migrations/*.sql` file.
 * @returns One {@link Statement} per non-empty top-level statement.
 */
export function extractStatements(raw: string): Statement[] {
  const stripped = _stripComments(raw);
  const pieces = _splitOnUnquotedSemicolons(stripped);
  return pieces
    .map((sql) => {
      return sql.trim();
    })
    .filter((sql) => {
      return sql.length > 0;
    })
    .map((sql) => {
      return {
        sql,
        kind: classifyStatement(sql),
        primaryTable: _findPrimaryTable(sql),
        fkReferences: _findFkReferences(sql),
      };
    });
}

const _ALTER_TABLE_DROP_PATTERNS: readonly RegExp[] = [
  /\b(enable|disable)\s+row\s+level\s+security\b/,
  // A `tsvector` column only serves Postgres full-text search.
  /\badd\s+column\s+("?\w+"?)\s+tsvector\b/,
  /\bvalidate\s+constraint\b/,
  // `ALTER TABLE ... ADD CONSTRAINT ... USING INDEX` is Postgres-only.
  /\busing\s+index\b/,
  // SQLite ALTER TABLE has no DROP / RENAME CONSTRAINT verbs.
  /\b(drop|rename)\s+constraint\b/,
];

const _POSTGRES_ONLY_DROP_PATTERNS: readonly RegExp[] = [
  /^(grant|revoke)\b/,
  /^alter\s+default\s+privileges\b/,
  /^(create|alter|drop)\s+(or\s+replace\s+)?policy\b/,
  /^(create|alter|drop)\s+(or\s+replace\s+)?function\b/,
  /^(create|alter|drop)\s+(or\s+replace\s+)?trigger\b/,
  /^(create|alter|drop)\s+type\b/,
  /^create\s+(or\s+replace\s+)?extension\b/,
  /^create\s+schema\b/,
  // Views are derived read models in analytics schemas; dropped like functions.
  /^(create|alter|drop)\s+(or\s+replace\s+)?(materialized\s+)?view\b/,
  /^comment\s+on\b/,
  /^set\b/,
  // Data-mutation backfills are superseded by snapshot bootstrap in SQLite.
  /^(update|insert|delete|truncate)\b/,
  // Postgres anonymous DO block (`do $$ ... $$;`) has no SQLite equivalent.
  /^do\s+\$/,
];

/**
 * Classify a single SQL statement by its leading keyword. The
 * classifier is deliberately keyword-based: it does not need to
 * understand the statement, just to decide whether the SQLite mirror
 * cares about it.
 *
 * @param sql - The raw SQL text of one statement.
 * @returns Whether the statement is schema-shape (keep), drop
 *   (Postgres-only), or unknown (extend the classifier).
 */
export function classifyStatement(sql: string): StatementKind {
  const normalized = sql.trim().toLowerCase();

  // Schema-shape patterns first so `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`
  // is dropped instead of matching the bare ALTER TABLE branch.
  if (/^alter\s+table\b/.test(normalized)) {
    const isDroppedAlter = _ALTER_TABLE_DROP_PATTERNS.some((pattern) => {
      return pattern.test(normalized);
    });
    return isDroppedAlter ? "drop" : "schema-shape";
  }
  if (/^(create|drop)\s+table\b/.test(normalized)) {
    return "schema-shape";
  }
  if (/^create\s+(unique\s+)?index\b/.test(normalized)) {
    // SQLite only builds B-tree indexes; drop GIN/GiST/SP-GiST/BRIN indexes.
    return /\busing\s+(gin|gist|spgist|brin)\b/.test(normalized)
      ? "drop"
      : "schema-shape";
  }
  if (/^drop\s+index\b/.test(normalized)) {
    return "schema-shape";
  }
  if (
    _POSTGRES_ONLY_DROP_PATTERNS.some((pattern) => {
      return pattern.test(normalized);
    })
  ) {
    return "drop";
  }
  return "unknown";
}

/**
 * True when the statement is schema-shape but identifies no primary
 * table on its own (today, only Postgres `DROP INDEX` qualifies because
 * the syntax names the index, not the table it belonged to). The
 * partition step includes these statements verbatim because SQLite
 * accepts them as-is.
 *
 * @param sql - The raw statement.
 * @returns True iff the statement is a "global" schema-shape one.
 */
export function isGlobalSchemaShape(sql: string): boolean {
  return /^\s*drop\s+index\b/i.test(sql);
}

function _stripComments(raw: string): string {
  // Remove /* ... */ blocks first (greedy across newlines), then -- lines.
  const noBlock = raw.replace(/\/\*[\s\S]*?\*\//g, "");
  return noBlock.replace(/--[^\n]*/g, "");
}

const _DOLLAR_TAG_PATTERN = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/;

type SemicolonScanState = {
  statements: string[];
  current: string;
  inSingle: boolean;
  inDouble: boolean;
  dollarTag: string | undefined;
  index: number;
};

function _advanceSemicolonScan(
  options: Readonly<{ raw: string; state: SemicolonScanState }>,
): void {
  const { raw, state } = options;
  const character = raw[state.index]!;
  if (state.dollarTag !== undefined) {
    const closer = `$${state.dollarTag}$`;
    if (character === "$" && raw.startsWith(closer, state.index)) {
      state.current += closer;
      state.index += closer.length;
      state.dollarTag = undefined;
      return;
    }
    state.current += character;
    state.index += 1;
    return;
  }
  if (!state.inDouble && character === "'") {
    state.inSingle = !state.inSingle;
  } else if (!state.inSingle && character === '"') {
    state.inDouble = !state.inDouble;
  } else if (!state.inSingle && !state.inDouble && character === "$") {
    const opener = _DOLLAR_TAG_PATTERN.exec(raw.slice(state.index));
    if (opener !== null) {
      state.dollarTag = opener[1] ?? "";
      state.current += opener[0];
      state.index += opener[0].length;
      return;
    }
  } else if (character === ";" && !state.inSingle && !state.inDouble) {
    state.statements.push(state.current);
    state.current = "";
    state.index += 1;
    return;
  }
  state.current += character;
  state.index += 1;
}

function _splitOnUnquotedSemicolons(raw: string): string[] {
  // Postgres uses `$tag$ ... $tag$` (or `$$ ... $$`) for procedural-language
  // function bodies whose semicolons are not statement terminators.
  const state: SemicolonScanState = {
    statements: [],
    current: "",
    inSingle: false,
    inDouble: false,
    dollarTag: undefined,
    index: 0,
  };
  /* oxlint-disable-next-line avandar/require-imperative-reason --
     Character scan with variable-width steps */
  while (state.index < raw.length) {
    _advanceSemicolonScan({ raw, state });
  }
  if (state.current.trim().length > 0) {
    state.statements.push(state.current);
  }
  return state.statements;
}

/*
 * Patterns used by _findPrimaryTable. The leading anchor `^\s*` ensures
 * we only pick up the table the statement is *acting on*, not table
 * names that happen to appear later (in FK clauses, USING clauses,
 * etc.).
 */
const _PRIMARY_TABLE_PATTERNS: RegExp[] = [
  /^\s*(?:create|alter|drop)\s+table\s+(?:if\s+(?:not\s+)?exists\s+)?(?:"?[a-zA-Z_][a-zA-Z0-9_]*"?\.)?"?([a-zA-Z_][a-zA-Z0-9_]*)"?/i,
  /^\s*create\s+(?:unique\s+)?index\s+(?:concurrently\s+)?(?:if\s+not\s+exists\s+)?(?:"?[a-zA-Z_][a-zA-Z0-9_]*"?\s+)?on\s+(?:"?[a-zA-Z_][a-zA-Z0-9_]*"?\.)?"?([a-zA-Z_][a-zA-Z0-9_]*)"?/i,
];

function _findPrimaryTable(sql: string): string | undefined {
  return _PRIMARY_TABLE_PATTERNS
    .map((re) => {
      return re.exec(sql);
    })
    .find((match) => {
      return match !== null && match[1] !== undefined;
    })?.[1];
}

/*
 * Match FOREIGN KEY clauses, including inline column-level REFERENCES.
 * The trailing `\(` (after optional whitespace) is what distinguishes
 * a real FK reference from GRANT REFERENCES ON TABLE, which has no
 * column list and would otherwise capture the next keyword (`on`) as
 * a table.
 */
const _FK_REFERENCE_PATTERN =
  /\breferences\s+(?:"?([a-zA-Z_][a-zA-Z0-9_]*)"?\s*\.\s*)?"?([a-zA-Z_][a-zA-Z0-9_]*)"?\s*\(/gi;

function _findFkReferences(sql: string): FkReference[] {
  const refs: FkReference[] = [];
  [...sql.matchAll(_FK_REFERENCE_PATTERN)].forEach((match) => {
    const rawSchema = match[1];
    const table = match[2];
    if (table === undefined) {
      return;
    }
    const schema =
      rawSchema === undefined || rawSchema.toLowerCase() === "public"
        ? undefined
        : rawSchema;
    refs.push({ schema, table });
  });
  return refs;
}
