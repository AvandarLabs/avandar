import { isDefined } from "@avandar/utils";
import Fuse from "fuse.js";
import type {
  OfflineChatSchema,
  OfflineChatSchemaColumn,
} from "$/types/offlineChat.types";

const COLUMN_ERROR_RE = /(?:Referenced column|column)\s+"([^"]+)"\s+not found/i;

/** Maps common invented column names to likely Schema labels (geo / time). */
const COLUMN_ALIAS_CANDIDATES: Readonly<Record<string, readonly string[]>> = {
  country: ["Country/Region", "country", "country_code", "nation"],
  state: ["Province/State", "state", "region", "administrative_area"],
  city: ["city", "City", "place"],
  date: ["date", "Date", "reported_date", "observation_date"],
};

function _findColumnNameByAlias(
  missing: string,
  columns: readonly OfflineChatSchemaColumn[],
): string | undefined {
  const candidates = COLUMN_ALIAS_CANDIDATES[missing.toLowerCase()];
  if (!candidates) {
    return undefined;
  }
  return candidates
    .map((candidate) => {
      return columns.find((entry) => {
        return (
          entry.name === candidate ||
          entry.name.toLowerCase() === candidate.toLowerCase()
        );
      });
    })
    .find(isDefined)?.name;
}

function _findColumnNameBySimilarity(
  missing: string,
  columns: readonly OfflineChatSchemaColumn[],
): string | undefined {
  const fuse = new Fuse(columns, {
    keys: ["name"],
    threshold: 0.42,
    ignoreLocation: true,
  });
  const top = fuse.search(missing)[0];
  if (!top || top.score === undefined || top.score > 0.42) {
    return undefined;
  }
  return top.item.name;
}

function _replaceColumnIdentifier(args: {
  sql: string;
  missing: string;
  replacement: string;
}): { sql: string; repaired: boolean; repairedColumn?: string } {
  const quotedMissing = `"${args.missing}"`;
  const quotedReplacement = `"${args.replacement}"`;
  let sql = args.sql;
  let repaired = false;

  if (sql.includes(quotedMissing)) {
    sql = sql.split(quotedMissing).join(quotedReplacement);
    repaired = true;
  }

  const unquotedPattern = new RegExp(
    `\\b${args.missing.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`,
    "gi",
  );
  if (unquotedPattern.test(sql)) {
    sql = sql.replace(unquotedPattern, quotedReplacement);
    repaired = true;
  }

  if (!repaired) {
    return { sql: args.sql, repaired: false };
  }

  return { sql, repaired: true, repairedColumn: args.replacement };
}

/**
 * Gets the missing column name from an error, or undefined if it does not
 * match.
 * Use it, for example, to identify a column reported missing by DuckDB.
 */
export function extractMissingColumnFromError(
  error: string,
): string | undefined {
  const match = COLUMN_ERROR_RE.exec(error);
  return match?.[1]?.trim();
}

type RepairOfflineColumnFromErrorOptions = {
  sql: string;
  error: string;
  schema: OfflineChatSchema;
  datasetId: string;
};

/**
 * Attempts to repair a missing column in SQL using the dataset schema.
 * Returns the SQL and repair status, with the replacement column on success.
 * Use it, for example, when handling a missing-column error from generated SQL.
 */
export function repairOfflineColumnFromError(
  args: RepairOfflineColumnFromErrorOptions,
): { sql: string; repaired: boolean; repairedColumn?: string } {
  const missing = extractMissingColumnFromError(args.error);
  if (!missing) {
    return { sql: args.sql, repaired: false };
  }

  const columns = args.schema.columns.filter((column) => {
    return column.dataset_id === args.datasetId;
  });
  const hasExactColumn = columns.some((column) => {
    return (
      column.name === missing ||
      column.name.toLowerCase() === missing.toLowerCase()
    );
  });
  if (columns.length === 0 || hasExactColumn) {
    return { sql: args.sql, repaired: false };
  }

  const replacement =
    _findColumnNameByAlias(missing, columns) ??
    _findColumnNameBySimilarity(missing, columns);
  if (!replacement) {
    return { sql: args.sql, repaired: false };
  }

  return _replaceColumnIdentifier({ sql: args.sql, missing, replacement });
}
