import type { CatalogColumn } from "@sync/src/register/register.types.ts";

const STRING_ESCAPES: Readonly<Record<string, string>> = {
  "''": "'",
  "\\'": "'",
  "\\\\": "\\",
  "\\b": "\b",
  "\\f": "\f",
  "\\n": "\n",
  "\\r": "\r",
  "\\t": "\t",
};

function _decodeEscapeString(body: string): string {
  return body.replace(/''|\\[\s\S]/g, (token) => {
    const value = STRING_ESCAPES[token];
    if (value === undefined) {
      throw new Error(
        `Unsupported escape ${token} in SQL default E'${body}'. Teach getColumnDefaultFromSql this escape before syncing it.`,
      );
    }
    return value;
  });
}

function _stringDefault({
  value,
  type,
}: {
  value: string;
  type: string;
}): unknown {
  if (type.endsWith("[]")) {
    if (value !== "{}") {
      throw new Error(
        "Unsupported array default. Classify the expression before syncing it.",
      );
    }
    return [];
  }
  return type === "jsonb" || type === "json" ? JSON.parse(value) : value;
}

/**
 * Converts SQL defaults for the column catalog built by _column.
 * Literals carry their value and dynamic defaults carry a tag resolved on
 * insert.
 * Unsupported expressions cause an error.
 */
export function getColumnDefaultFromSql({
  sql,
  type,
}: {
  sql: string;
  type: string;
}): CatalogColumn["defaultValue"] {
  const normalized = sql.replace(/\s+/g, "").toLowerCase();
  if (normalized === "now()" || normalized === "current_timestamp") {
    return { kind: "submitted_at" };
  }
  if (normalized === "auth.uid()") {
    return { kind: "person_id" };
  }
  if (normalized === "gen_random_uuid()") {
    return { kind: "generated_uuid" };
  }
  const literal =
    /^(?:e'((?:\\[\s\S]|''|[^'\\])*)'|'((?:''|[^'])*)')(?:\s*::[\w.]+(?:\[\])?)?$/i.exec(
      sql,
    );
  if (literal) {
    const value =
      literal[1] === undefined
        ? literal[2]!.replaceAll("''", "'")
        : _decodeEscapeString(literal[1]);
    return { kind: "literal", value: _stringDefault({ value, type }) };
  }
  if (/^(?:-?\d+(?:\.\d+)?|true|false|null)$/i.test(sql)) {
    return { kind: "literal", value: JSON.parse(sql.toLowerCase()) };
  }
  throw new Error(
    `Unsupported default expression ${sql}. Classify it before syncing it.`,
  );
}
