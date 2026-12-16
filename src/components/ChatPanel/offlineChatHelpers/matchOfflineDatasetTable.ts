import { propEq } from "@avandar/utils";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import { RelationRef } from "$/models/relations/RelationRef/RelationRef";
import { fuzzyMatchOfflineDatasetByName } from "./fuzzyMatchOfflineDatasetByName/fuzzyMatchOfflineDatasetByName";
import { OfflineDatasetLabelMatch } from "./OfflineDatasetLabelMatch";
import type { OfflineChatSchemaDataset } from "$/types/offlineChat.types";

/** DuckDB/Postgres catalog names small models hallucinate on errors. */
export const FORBIDDEN_TABLE_NAMES = new Set([
  "pg_database",
  "pg_catalog",
  "information_schema",
  "sqlite_master",
  "duckdb_tables",
  "duckdb_columns",
  "__forbidden_table_removed__",
]);

const MIN_TABLE_REF_HEURISTIC_SCORE = 2;

type MatchOfflineDatasetTableArgs = {
  tableRef: string;
  datasets: readonly OfflineChatSchemaDataset[];
  lastUserPrompt: string;
  preferredDatasetId?: string;
  concepts?: ReadonlyArray<{ id: string; name: string }>;
};

function _stripTableQuotes(tableRef: string): string {
  return tableRef.replace(/^"+|"+$/g, "").trim();
}

function _isConceptTableRef(
  options: Readonly<{
    ref: string;
    concepts: ReadonlyArray<{ id: string; name: string }>;
  }>,
): boolean {
  const { ref, concepts } = options;
  if (RelationRef.fromTableName(ref)?.kind === "concept") {
    return true;
  }
  return SqlTableAlias.fromConcepts(concepts).some((entry) => {
    return entry.alias === ref || entry.tableName === ref;
  });
}

function _exactDatasetMatch(options: {
  tableRef: string;
  datasets: readonly OfflineChatSchemaDataset[];
}): OfflineChatSchemaDataset | undefined {
  const { tableRef, datasets } = options;
  return datasets.find((dataset) => {
    return (
      dataset.id === tableRef ||
      dataset.name === tableRef ||
      dataset.name.toLowerCase() === tableRef.toLowerCase()
    );
  });
}

function _matchByHeuristicOrFuzzy(
  options: MatchOfflineDatasetTableArgs & { ref: string },
): OfflineChatSchemaDataset | undefined {
  const { ref } = options;
  const promptTokens = OfflineDatasetLabelMatch.tokenize(
    `${options.lastUserPrompt.toLowerCase()} ${ref.toLowerCase()}`,
  );
  const { dataset: best, score: bestScore } = options.datasets.reduce<{
    dataset?: OfflineChatSchemaDataset;
    score: number;
  }>(
    (bestMatch, dataset) => {
      const score = OfflineDatasetLabelMatch.score({
        datasetName: dataset.name,
        promptTokens,
      });
      return score > bestMatch.score ? { dataset, score } : bestMatch;
    },
    { score: -1 },
  );
  if (best && bestScore >= MIN_TABLE_REF_HEURISTIC_SCORE) {
    return best;
  }
  const fuzzyMatch = fuzzyMatchOfflineDatasetByName({
    searchText: ref,
    datasets: options.datasets,
  });
  if (fuzzyMatch) {
    return fuzzyMatch;
  }
  return options.preferredDatasetId
    ? options.datasets.find(propEq("id", options.preferredDatasetId))
    : undefined;
}

/**
 * Maps a model-chosen table string onto a workspace dataset id, or undefined
 * when the reference is forbidden or too ambiguous to remap safely.
 */
export function matchOfflineDatasetTable(
  args: MatchOfflineDatasetTableArgs,
): OfflineChatSchemaDataset | undefined {
  const ref = _stripTableQuotes(args.tableRef);
  if (!ref || FORBIDDEN_TABLE_NAMES.has(ref.toLowerCase())) {
    return undefined;
  }
  if (_isConceptTableRef({ ref, concepts: args.concepts ?? [] })) {
    return undefined;
  }

  const aliases = SqlTableAlias.fromDatasets(args.datasets);
  const aliasDatasetId = SqlTableAlias.getDatasetIdFromAlias(ref, aliases);
  if (aliasDatasetId) {
    return args.datasets.find(propEq("id", aliasDatasetId));
  }

  const exact = _exactDatasetMatch({ tableRef: ref, datasets: args.datasets });
  if (exact) {
    return exact;
  }

  const isKnownWorkspaceTable = args.datasets.some(propEq("id", ref));
  if (args.preferredDatasetId && !isKnownWorkspaceTable) {
    const preferred = args.datasets.find(propEq("id", args.preferredDatasetId));
    if (preferred) {
      return preferred;
    }
  }

  return _matchByHeuristicOrFuzzy({ ...args, ref });
}
