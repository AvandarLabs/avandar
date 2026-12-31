import { uuid } from "$/lib/uuid";
import { DataVizFilters } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizFilters/DataVizFilters";
import type { QueryResultColumnBindingRegistry } from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings.types";
import type {
  AvaVizConfig,
  VizType,
} from "$/models/vizs/AvaVizConfig/AvaVizConfig.types";
import type {
  GlobalFilterSubscription,
  LocalFilter,
} from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizFilters/DataVizFilters";
import type { DataPageFilterTargets } from "@/views/DataPagesApp/DataPageFilterStateManager/makeColumnBindingsFromDataPageFilters/makeColumnBindingsFromDataPageFilters";

type DataVizDataPageBlockProps = {
  id: string;
  columnBindingVersion: 1;
  columnBindings: QueryResultColumnBindingRegistry;
  globalFilterTargets: DataPageFilterTargets;
  nlQuery: {
    prompt: string;
    rawSql: string;
    generations: ReadonlyArray<{ prompt: string; rawSql: string }>;
  };
  vizType: VizType;
  vizConfig: AvaVizConfig;
  globalFilterSubscription: GlobalFilterSubscription;
  localFilters: readonly LocalFilter[];
};

type CreateDataVizBlockOptions = {
  columnBindings: QueryResultColumnBindingRegistry;
  rawSql: string;
  prompt: string | undefined;
  vizType: VizType;
  vizConfig: AvaVizConfig;
};

/**
 * Fallback prompt used when the Data Explorer's `state.nlPrompt` is empty
 * (e.g. the SQL was hand-edited or loaded from the URL `?sql=` parameter).
 *
 * `DataVizPBlock` short-circuits to an "add a prompt" placeholder whenever
 * `nlQuery.prompt` is empty, so writing this default keeps the saved block
 * renderable inside the data page editor.
 */
export const DATA_EXPLORER_FALLBACK_PROMPT = "Saved from Data Explorer";

/**
 * The shape of a DataViz entry inside a data page's Puck `content` array.
 *
 * Mirrors the structure produced by the data page editor when a `DataViz`
 * block is dragged in and configured, and matches the seed payload used by
 * the e2e fixture in `tests/e2e/helpers/createDataPageWithDataVizBlock.ts`.
 * Kept loosely typed here because `shared` does not own the Puck props type
 * (it lives under `src/views/DataPagesApp/AvaPage/pblocks/...`).
 */
export type DataVizDataPageBlock = {
  type: "DataViz";
  props: DataVizDataPageBlockProps;
};

/**
 * Build a DataViz data page block from the Data Explorer's current query and
 * visualization state.
 *
 * Stamps a fresh `props.id` per call so the block has a stable identifier
 * inside the data page's Puck data. The prompt and rawSql are also pushed
 * into `generations` as the initial generation so the block behaves like one
 * created from the data page editor's NL query field.
 */
export function createDataVizBlock(
  args: CreateDataVizBlockOptions,
): DataVizDataPageBlock {
  const trimmedPrompt = args.prompt?.trim() ?? "";
  const normalizedPrompt =
    trimmedPrompt.length > 0 ? trimmedPrompt : DATA_EXPLORER_FALLBACK_PROMPT;
  const id = uuid();
  return {
    type: "DataViz",
    props: {
      id,
      columnBindingVersion: 1,
      columnBindings: { ...args.columnBindings, scopeKey: id },
      globalFilterTargets: {},
      nlQuery: {
        prompt: normalizedPrompt,
        rawSql: args.rawSql,
        generations: [
          {
            prompt: normalizedPrompt,
            rawSql: args.rawSql,
          },
        ],
      },
      vizType: args.vizType,
      vizConfig: args.vizConfig,
      globalFilterSubscription: DataVizFilters.defaultGlobalFilterSubscription,
      localFilters: DataVizFilters.defaultDataVizFilterProps.localFilters,
    },
  };
}
