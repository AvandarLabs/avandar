import { propEq } from "@avandar/utils";
import { fuzzyMatchOfflineDatasetByName } from "@/components/ChatPanel/offlineChatHelpers/fuzzyMatchOfflineDatasetByName/fuzzyMatchOfflineDatasetByName";
import { matchOfflineDatasetTable } from "@/components/ChatPanel/offlineChatHelpers/matchOfflineDatasetTable";
import { OfflineDatasetLabelMatch } from "@/components/ChatPanel/offlineChatHelpers/OfflineDatasetLabelMatch";
import type {
  OfflineChatSchema,
  OfflineChatSchemaDataset,
} from "$/types/offlineChat.types";

/** Minimum score to prefer label match over fuzzy or open-dataset fallbacks. */
const MIN_LABEL_MATCH_SCORE = 2;

type GetOfflineDatasetFromPromptArgs = {
  schema: OfflineChatSchema;
  lastUserPrompt: string;
  openDatasetId?: string;
  /** When analyze JSON includes a valid table alias or id, it wins. */
  analyzeTableName?: string;
};

function _matchFromAnalyzeRef(
  args: GetOfflineDatasetFromPromptArgs,
  analyzeRef: string,
): OfflineChatSchemaDataset | undefined {
  const fromAnalyzeId = args.schema.datasets.find(propEq("id", analyzeRef));
  if (fromAnalyzeId) {
    return fromAnalyzeId;
  }
  return matchOfflineDatasetTable({
    tableRef: analyzeRef,
    datasets: args.schema.datasets,
    lastUserPrompt: args.lastUserPrompt,
    preferredDatasetId: args.openDatasetId,
  });
}

function _findBestLabelMatch(
  datasets: readonly OfflineChatSchemaDataset[],
  lastUserPrompt: string,
): { dataset?: OfflineChatSchemaDataset; score: number } {
  const promptTokens = OfflineDatasetLabelMatch.tokenize(
    lastUserPrompt.toLowerCase(),
  );
  return datasets.reduce<{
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
}

function _matchFallbackDataset(
  args: GetOfflineDatasetFromPromptArgs,
  analyzeRef: string | undefined,
  best: { dataset?: OfflineChatSchemaDataset; score: number },
): OfflineChatSchemaDataset | undefined {
  const fuzzyFromPrompt = fuzzyMatchOfflineDatasetByName({
    searchText: args.lastUserPrompt,
    datasets: args.schema.datasets,
  });
  if (fuzzyFromPrompt) {
    return fuzzyFromPrompt;
  }
  if (analyzeRef) {
    const fuzzyFromAnalyze = fuzzyMatchOfflineDatasetByName({
      searchText: analyzeRef,
      datasets: args.schema.datasets,
    });
    if (fuzzyFromAnalyze) {
      return fuzzyFromAnalyze;
    }
  }
  if (args.openDatasetId) {
    const open = args.schema.datasets.find(propEq("id", args.openDatasetId));
    if (open) {
      return open;
    }
  }
  return best.dataset && best.score > 0 ? best.dataset : undefined;
}

/**
 * Picks the workspace dataset that best matches the user question. Tries exact
 * and token heuristics first, then a fuzzy match of the dataset names
 * against the prompt text, then falls back to the currently open dataset.
 */
export function getOfflineDatasetFromPrompt(
  args: GetOfflineDatasetFromPromptArgs,
): OfflineChatSchemaDataset | undefined {
  const analyzeRef = args.analyzeTableName?.trim();
  if (analyzeRef) {
    const fromAnalyze = _matchFromAnalyzeRef(args, analyzeRef);
    if (fromAnalyze) {
      return fromAnalyze;
    }
  }

  if (args.schema.datasets.length === 0) {
    return undefined;
  }
  if (args.schema.datasets.length === 1) {
    return args.schema.datasets[0];
  }

  const best = _findBestLabelMatch(args.schema.datasets, args.lastUserPrompt);
  if (best.dataset && best.score >= MIN_LABEL_MATCH_SCORE) {
    return best.dataset;
  }
  return _matchFallbackDataset(args, analyzeRef, best);
}
