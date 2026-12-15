import { prop } from "@avandar/utils";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import { devLogOfflineChat } from "@/components/ChatPanel/offlineChatHelpers/devLogOfflineChat";
import { getOfflineDatasetFromPrompt } from "@/components/ChatPanel/offlineChatHelpers/getOfflineDatasetFromPrompt/getOfflineDatasetFromPrompt";
import { forceFromTableToDatasetId } from "@/components/ChatPanel/offlineChatHelpers/repairOfflineGeneratedSql/forceFromTableToDatasetId/forceFromTableToDatasetId";
import { OfflineSqlHallucinationSubstitutions } from "@/components/ChatPanel/offlineChatHelpers/repairOfflineGeneratedSql/OfflineSqlHallucinationSubstitutions/OfflineSqlHallucinationSubstitutions";
import { repairOfflineColumnFromError } from "@/components/ChatPanel/offlineChatHelpers/repairOfflineGeneratedSql/repairOfflineColumnFromError";
import { runOfflineSqlParseRepairRounds } from "@/components/ChatPanel/offlineChatHelpers/repairOfflineGeneratedSql/repairOfflineSqlAst";
import type { OfflineChatSchema } from "$/types/offlineChat.types";

/** Public type for repair offline generated SQL args. */
export type RepairOfflineGeneratedSqlArgs = {
  sql: string;
  schema: OfflineChatSchema;
  lastUserPrompt: string;
  openDatasetId?: string;
  analyzeTableName?: string;
  /** Pipeline-resolved dataset; skips re-resolve when set. */
  resolvedDatasetId?: string;
  /** DuckDB error from the previous execution attempt. */
  executionError?: string;
};

/** Result returned by repair offline generated SQL. */
export type RepairOfflineGeneratedSqlResult = {
  sql: string;
  /** Human-readable steps applied (for debugging and future UI). */
  appliedSteps: readonly string[];
  resolvedDatasetId?: string;
};

function _buildAllowedTableIdSet(
  schema: OfflineChatSchema,
): ReadonlySet<string> {
  const datasetIds = schema.datasets.map(prop("id"));
  const conceptTableNames = SqlTableAlias.fromConcepts(
    schema.concepts ?? [],
  ).map((entry) => {
    return entry.tableName;
  });
  return new Set([...datasetIds, ...conceptTableNames]);
}

type ApplyForcedDatasetTableIdOptions = {
  sql: string;
  datasetTableId?: string;
  allowedTableIds: ReadonlySet<string>;
  appliedSteps: string[];
};

function _applyForcedDatasetTableId(
  args: ApplyForcedDatasetTableIdOptions,
): string {
  if (!args.datasetTableId) {
    return args.sql;
  }
  const forced = forceFromTableToDatasetId({
    sql: args.sql,
    datasetTableId: args.datasetTableId,
    allowedTableIds: args.allowedTableIds,
  });
  if (forced.changed) {
    args.appliedSteps.push("force_from_to_resolved_dataset");
  }
  return forced.sql;
}

function _replaceForbiddenSystemTables(
  sql: string,
  preferredDatasetId: string,
  appliedSteps: string[],
): string {
  let current = sql;
  if (current.includes("__FORBIDDEN_TABLE_REMOVED__")) {
    current = current.replace(
      /"__FORBIDDEN_TABLE_REMOVED__"/gi,
      `"${preferredDatasetId}"`,
    );
    appliedSteps.push("replace_forbidden_system_table");
  }
  if (/\bpg_database\b/i.test(current)) {
    current = current.replace(
      /\b(?:FROM|JOIN)\s+(?:"|')?pg_database(?:"|')?/gi,
      `FROM "${preferredDatasetId}"`,
    );
    appliedSteps.push("replace_pg_database_literal");
  }
  return current;
}

type ApplyPreParseRepairsOptions = {
  sql: string;
  schema: OfflineChatSchema;
  preferredDatasetId?: string;
  allowedTableIds: ReadonlySet<string>;
  appliedSteps: string[];
};

function _applyPreParseRepairs(args: ApplyPreParseRepairsOptions): string {
  let sql = args.sql.trim();
  const aliases = SqlTableAlias.fromSchema({
    datasets: args.schema.datasets,
    concepts: args.schema.concepts ?? [],
  });
  const sqlWithIds = SqlTableAlias.applyToSql(sql, aliases);
  if (sqlWithIds !== sql) {
    args.appliedSteps.push("apply_sql_table_aliases");
    sql = sqlWithIds;
  }
  sql = _applyForcedDatasetTableId({
    sql,
    datasetTableId: args.preferredDatasetId,
    allowedTableIds: args.allowedTableIds,
    appliedSteps: args.appliedSteps,
  });
  const substitutions = OfflineSqlHallucinationSubstitutions.apply(sql);
  if (substitutions.appliedRuleIds.length > 0) {
    args.appliedSteps.push(...substitutions.appliedRuleIds);
    sql = substitutions.sql;
  }
  return args.preferredDatasetId
    ? _replaceForbiddenSystemTables(
        sql,
        args.preferredDatasetId,
        args.appliedSteps,
      )
    : sql;
}

function _applyFinalSubstitutions(sql: string, appliedSteps: string[]): string {
  const finalSub = OfflineSqlHallucinationSubstitutions.apply(sql);
  if (finalSub.appliedRuleIds.length === 0) {
    return sql;
  }
  const appliedStepSet = new Set(appliedSteps);
  appliedSteps.push(
    ...finalSub.appliedRuleIds.filter((ruleId) => {
      return !appliedStepSet.has(ruleId);
    }),
  );
  return finalSub.sql;
}

type ApplyPostParseRepairsOptions = {
  sql: string;
  schema: OfflineChatSchema;
  preferredDatasetId?: string;
  allowedTableIds: ReadonlySet<string>;
  executionError?: string;
  appliedSteps: string[];
};

function _applyPostParseRepairs(args: ApplyPostParseRepairsOptions): string {
  const forcedOnce = _applyForcedDatasetTableId({
    sql: args.sql,
    datasetTableId: args.preferredDatasetId,
    allowedTableIds: args.allowedTableIds,
    appliedSteps: args.appliedSteps,
  });
  const substituted = _applyFinalSubstitutions(forcedOnce, args.appliedSteps);
  const forcedTwice = _applyForcedDatasetTableId({
    sql: substituted,
    datasetTableId: args.preferredDatasetId,
    allowedTableIds: args.allowedTableIds,
    appliedSteps: args.appliedSteps,
  });
  if (!args.executionError || !args.preferredDatasetId) {
    return forcedTwice;
  }
  const columnRepair = repairOfflineColumnFromError({
    sql: forcedTwice,
    error: args.executionError,
    schema: args.schema,
    datasetId: args.preferredDatasetId,
  });
  if (!columnRepair.repaired) {
    return forcedTwice;
  }
  args.appliedSteps.push(
    `repair_column_${columnRepair.repairedColumn ?? "unknown"}`,
  );
  return columnRepair.sql;
}

type LogRepairStartOptions = {
  input: RepairOfflineGeneratedSqlArgs;
  resolvedFromPrompt?: string;
  preferredDatasetId?: string;
  allowedTableIds: ReadonlySet<string>;
};

function _logRepairStart(args: LogRepairStartOptions): void {
  devLogOfflineChat("repairOfflineGeneratedSql:start", {
    sqlIn: args.input.sql.trim(),
    datasetCount: args.input.schema.datasets.length,
    datasetLabels: args.input.schema.datasets.map((dataset) => {
      return { id: dataset.id, name: dataset.name };
    }),
    openDatasetId: args.input.openDatasetId,
    resolvedFromPrompt: args.resolvedFromPrompt,
    resolvedDatasetIdArg: args.input.resolvedDatasetId,
    preferredDatasetId: args.preferredDatasetId,
    allowedTableIds: [...args.allowedTableIds],
  });
}

/**
 * Deterministic offline SQL repair: substitution dictionary, parse/remap tables
 * via node-sql-parser, fuzzy dataset matching, and optional column repair from
 * DuckDB errors.
 */
export function repairOfflineGeneratedSql(
  args: RepairOfflineGeneratedSqlArgs,
): RepairOfflineGeneratedSqlResult {
  const appliedSteps: string[] = [];
  const datasetFromPrompt = getOfflineDatasetFromPrompt({
    schema: args.schema,
    lastUserPrompt: args.lastUserPrompt,
    openDatasetId: args.openDatasetId,
    analyzeTableName: args.analyzeTableName,
  });
  const preferredDatasetId =
    args.resolvedDatasetId ?? datasetFromPrompt?.id ?? args.openDatasetId;
  const allowedTableIds = _buildAllowedTableIdSet(args.schema);
  _logRepairStart({
    input: args,
    resolvedFromPrompt: datasetFromPrompt?.id,
    preferredDatasetId,
    allowedTableIds,
  });

  const shared = {
    schema: args.schema,
    preferredDatasetId,
    allowedTableIds,
    appliedSteps,
  };
  const preRepaired = _applyPreParseRepairs({ ...shared, sql: args.sql });
  const parsed = runOfflineSqlParseRepairRounds({
    ...shared,
    sql: preRepaired,
    lastUserPrompt: args.lastUserPrompt,
  });
  const sql = _applyPostParseRepairs({
    ...shared,
    sql: parsed,
    executionError: args.executionError,
  });
  devLogOfflineChat("repairOfflineGeneratedSql:done", {
    sqlOut: sql,
    appliedSteps,
    preferredDatasetId,
  });
  return { sql, appliedSteps, resolvedDatasetId: preferredDatasetId };
}
