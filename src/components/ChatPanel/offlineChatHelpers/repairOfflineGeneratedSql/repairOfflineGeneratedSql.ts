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

function _applyForcedDatasetTableId(options: {
  sql: string;
  datasetTableId?: string;
  allowedTableIds: ReadonlySet<string>;
  appliedSteps: string[];
}): string {
  if (!options.datasetTableId) {
    return options.sql;
  }
  const forced = forceFromTableToDatasetId({
    sql: options.sql,
    datasetTableId: options.datasetTableId,
    allowedTableIds: options.allowedTableIds,
  });
  if (forced.changed) {
    options.appliedSteps.push("force_from_to_resolved_dataset");
  }
  return forced.sql;
}

function _replaceForbiddenSystemTables(options: {
  sql: string;
  preferredDatasetId: string;
  appliedSteps: string[];
}): string {
  let current = options.sql;
  if (current.includes("__FORBIDDEN_TABLE_REMOVED__")) {
    current = current.replace(
      /"__FORBIDDEN_TABLE_REMOVED__"/gi,
      `"${options.preferredDatasetId}"`,
    );
    options.appliedSteps.push("replace_forbidden_system_table");
  }
  if (/\bpg_database\b/i.test(current)) {
    current = current.replace(
      /\b(?:FROM|JOIN)\s+(?:"|')?pg_database(?:"|')?/gi,
      `FROM "${options.preferredDatasetId}"`,
    );
    options.appliedSteps.push("replace_pg_database_literal");
  }
  return current;
}

function _applyPreParseRepairs(options: {
  sql: string;
  schema: OfflineChatSchema;
  preferredDatasetId?: string;
  allowedTableIds: ReadonlySet<string>;
  appliedSteps: string[];
}): string {
  let sql = options.sql.trim();
  const aliases = SqlTableAlias.fromSchema({
    datasets: options.schema.datasets,
    concepts: options.schema.concepts ?? [],
  });
  const sqlWithIds = SqlTableAlias.applyToSql(sql, aliases);
  if (sqlWithIds !== sql) {
    options.appliedSteps.push("apply_sql_table_aliases");
    sql = sqlWithIds;
  }
  sql = _applyForcedDatasetTableId({
    sql,
    datasetTableId: options.preferredDatasetId,
    allowedTableIds: options.allowedTableIds,
    appliedSteps: options.appliedSteps,
  });
  const substitutions = OfflineSqlHallucinationSubstitutions.apply(sql);
  if (substitutions.appliedRuleIds.length > 0) {
    options.appliedSteps.push(...substitutions.appliedRuleIds);
    sql = substitutions.sql;
  }
  return options.preferredDatasetId
    ? _replaceForbiddenSystemTables({
        sql,
        preferredDatasetId: options.preferredDatasetId,
        appliedSteps: options.appliedSteps,
      })
    : sql;
}

function _applyFinalSubstitutions(options: {
  sql: string;
  appliedSteps: string[];
}): string {
  const finalSub = OfflineSqlHallucinationSubstitutions.apply(options.sql);
  if (finalSub.appliedRuleIds.length === 0) {
    return options.sql;
  }
  const appliedStepSet = new Set(options.appliedSteps);
  options.appliedSteps.push(
    ...finalSub.appliedRuleIds.filter((ruleId) => {
      return !appliedStepSet.has(ruleId);
    }),
  );
  return finalSub.sql;
}

function _applyPostParseRepairs(options: {
  sql: string;
  schema: OfflineChatSchema;
  preferredDatasetId?: string;
  allowedTableIds: ReadonlySet<string>;
  executionError?: string;
  appliedSteps: string[];
}): string {
  const forcedOnce = _applyForcedDatasetTableId({
    sql: options.sql,
    datasetTableId: options.preferredDatasetId,
    allowedTableIds: options.allowedTableIds,
    appliedSteps: options.appliedSteps,
  });
  const substituted = _applyFinalSubstitutions({
    sql: forcedOnce,
    appliedSteps: options.appliedSteps,
  });
  const forcedTwice = _applyForcedDatasetTableId({
    sql: substituted,
    datasetTableId: options.preferredDatasetId,
    allowedTableIds: options.allowedTableIds,
    appliedSteps: options.appliedSteps,
  });
  if (!options.executionError || !options.preferredDatasetId) {
    return forcedTwice;
  }
  const columnRepair = repairOfflineColumnFromError({
    sql: forcedTwice,
    error: options.executionError,
    schema: options.schema,
    datasetId: options.preferredDatasetId,
  });
  if (!columnRepair.repaired) {
    return forcedTwice;
  }
  options.appliedSteps.push(
    `repair_column_${columnRepair.repairedColumn ?? "unknown"}`,
  );
  return columnRepair.sql;
}

function _logRepairStart(options: {
  input: RepairOfflineGeneratedSqlArgs;
  resolvedFromPrompt?: string;
  preferredDatasetId?: string;
  allowedTableIds: ReadonlySet<string>;
}): void {
  devLogOfflineChat("repairOfflineGeneratedSql:start", {
    sqlIn: options.input.sql.trim(),
    datasetCount: options.input.schema.datasets.length,
    datasetLabels: options.input.schema.datasets.map((dataset) => {
      return { id: dataset.id, name: dataset.name };
    }),
    openDatasetId: options.input.openDatasetId,
    resolvedFromPrompt: options.resolvedFromPrompt,
    resolvedDatasetIdArg: options.input.resolvedDatasetId,
    preferredDatasetId: options.preferredDatasetId,
    allowedTableIds: [...options.allowedTableIds],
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
