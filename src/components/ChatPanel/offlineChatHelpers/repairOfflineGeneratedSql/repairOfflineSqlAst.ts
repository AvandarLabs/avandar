import { Parser } from "node-sql-parser";
import { matchOfflineDatasetTable } from "@/components/ChatPanel/offlineChatHelpers/matchOfflineDatasetTable";
import { OfflineSqlHallucinationSubstitutions } from "@/components/ChatPanel/offlineChatHelpers/repairOfflineGeneratedSql/OfflineSqlHallucinationSubstitutions/OfflineSqlHallucinationSubstitutions";
import { OfflineSqlTableNamespaces } from "@/components/ChatPanel/offlineChatHelpers/repairOfflineGeneratedSql/OfflineSqlTableNamespaces/OfflineSqlTableNamespaces";
import type { OfflineChatSchema } from "$/types/offlineChat.types";
import type { Select } from "node-sql-parser";

const PARSER_DATABASE = "postgresql";
const MAX_REPAIR_ROUNDS = 4;

type FromEntry = Record<string, unknown>;

/**
 * A parsed SELECT. The index signature lets the namespace helpers read fields
 * that the parser's Select type does not list.
 */
type SelectAst = Select & Record<string, unknown>;

type ParseRemapResult = {
  sql: string;
  ok: boolean;
  error?: string;
  remapped: boolean;
  namespaceStripped?: boolean;
  tablesRemapped?: boolean;
};

function _applyParseFailureHeuristics({
  sql,
  errorMessage,
}: {
  sql: string;
  errorMessage: string;
}): { sql: string; applied: string[] } {
  const applied: string[] = [];
  let current = sql;
  if (/\bTOP\b/i.test(errorMessage) || /\bSELECT\s+TOP\b/i.test(current)) {
    const normalizedSql =
      OfflineSqlHallucinationSubstitutions.normalizeSelectTopToLimit(current);
    if (normalizedSql !== current) {
      applied.push("parse_heuristic_top_to_limit");
      current = normalizedSql;
    }
  }
  if (/FROM/i.test(errorMessage)) {
    const { sql: quoted, appliedRuleIds } =
      OfflineSqlHallucinationSubstitutions.apply(current);
    if (quoted !== current) {
      applied.push(
        ...appliedRuleIds.map((id) => {
          return `parse_heuristic_${id}`;
        }),
      );
      current = quoted;
    }
  }
  return { sql: current, applied };
}

function _remapTableInFromList({
  fromList,
  options,
}: {
  fromList: unknown;
  options: {
    datasets: OfflineChatSchema["datasets"];
    concepts: OfflineChatSchema["concepts"];
    lastUserPrompt: string;
    preferredDatasetId?: string;
  };
}): boolean {
  if (!Array.isArray(fromList)) {
    return false;
  }
  let changed = false;
  fromList.forEach((rawItem) => {
    const item = rawItem as FromEntry;
    const tableName = typeof item.table === "string" ? item.table : undefined;
    if (!tableName) {
      return;
    }
    const matched = matchOfflineDatasetTable({
      tableRef: tableName,
      datasets: options.datasets,
      lastUserPrompt: options.lastUserPrompt,
      preferredDatasetId: options.preferredDatasetId,
      concepts: options.concepts ?? [],
    });
    if (matched && matched.id !== tableName) {
      item.table = matched.id;
      changed = true;
    }
  });
  return changed;
}

function _parseSingleSelectAst({
  parser,
  sql,
}: {
  parser: Parser;
  sql: string;
}): { ast: SelectAst } | { error: string } {
  let parsedAst = parser.astify(sql.trim(), { database: PARSER_DATABASE });
  if (Array.isArray(parsedAst)) {
    if (parsedAst.length !== 1) {
      return { error: "multiple statements" };
    }
    parsedAst = parsedAst[0]!;
  }
  if (!parsedAst || parsedAst.type !== "select") {
    return { error: "not a select" };
  }
  return { ast: parsedAst as SelectAst };
}

function _tryParseRemapAndSqlify(options: {
  sql: string;
  schema: OfflineChatSchema;
  lastUserPrompt: string;
  preferredDatasetId?: string;
}): ParseRemapResult {
  const parser = new Parser();
  try {
    const parsed = _parseSingleSelectAst({ parser, sql: options.sql });
    if ("error" in parsed) {
      return {
        sql: options.sql,
        ok: false,
        error: parsed.error,
        remapped: false,
      };
    }
    const namespaceStripped = OfflineSqlTableNamespaces.stripInSelectAst(
      parsed.ast,
    );
    const tablesRemapped = _remapTableInFromList({
      fromList: parsed.ast.from,
      options: {
        datasets: options.schema.datasets,
        concepts: options.schema.concepts,
        lastUserPrompt: options.lastUserPrompt,
        preferredDatasetId: options.preferredDatasetId,
      },
    });
    const sql = parser.sqlify(parsed.ast);
    return {
      sql,
      ok: true,
      remapped: tablesRemapped || namespaceStripped,
      namespaceStripped,
      tablesRemapped,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { sql: options.sql, ok: false, error: message, remapped: false };
  }
}

type RunOfflineSqlParseRepairRoundsArgs = {
  sql: string;
  schema: OfflineChatSchema;
  lastUserPrompt: string;
  preferredDatasetId?: string;
  appliedSteps: string[];
};

/**
 * Iteratively strips namespaces, parses/remaps FROM tables, and applies parse
 * failure heuristics until SQL parses cleanly or reaches a fixed point.
 */
export function runOfflineSqlParseRepairRounds(
  args: RunOfflineSqlParseRepairRoundsArgs,
): string {
  let sql = args.sql;
  for (let round = 0; round < MAX_REPAIR_ROUNDS; round += 1) {
    const before = sql;
    const namespaceStrippedSql = OfflineSqlTableNamespaces.stripInSql(sql);
    if (namespaceStrippedSql !== sql) {
      args.appliedSteps.push("strip_table_namespace_qualifiers");
      sql = namespaceStrippedSql;
    }
    const attempt = _tryParseRemapAndSqlify({
      sql,
      schema: args.schema,
      lastUserPrompt: args.lastUserPrompt,
      preferredDatasetId: args.preferredDatasetId,
    });
    if (attempt.ok) {
      sql = attempt.sql;
      if (attempt.namespaceStripped) {
        args.appliedSteps.push("parser_strip_table_namespaces");
      }
      if (attempt.tablesRemapped) {
        args.appliedSteps.push("parser_remap_table_names");
      }
      break;
    }
    const heuristic = _applyParseFailureHeuristics({
      sql,
      errorMessage: attempt.error ?? "",
    });
    if (heuristic.applied.length > 0) {
      args.appliedSteps.push(...heuristic.applied);
      sql = heuristic.sql;
    }
    if (sql === before) {
      break;
    }
  }
  return sql;
}
