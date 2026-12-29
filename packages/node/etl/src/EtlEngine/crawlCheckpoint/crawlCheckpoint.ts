import {
  getAdvancedCheckpoint,
  isCrawlContiguousWithCheckpoint,
} from "@etl/EtlEngine/checkpointRules/checkpointRules";
import { resolveRunWindow } from "@etl/EtlEngine/resolveRunWindow/resolveRunWindow";
import type {
  EtlPipelineRunId,
  EtlRunOptions,
  EtlRunWindow,
} from "@etl/EtlEngine/EtlEngine.types";
import type {
  CheckpointKey,
  CheckpointStore,
} from "@etl/stores/EtlStores.types";

/**
 * One crawl's checkpoint: where it is stored, its value now, and whether
 * this crawl's pages may move it.
 */
export type CrawlCheckpoint = Readonly<{
  store: CheckpointStore;
  key: CheckpointKey;
  current: Date | undefined;
  canAdvance: boolean;
}>;

/** Where a crawl starts, and the checkpoint it advances. */
export type CrawlStart = Readonly<{
  window: EtlRunWindow;
  /** Undefined when there is no checkpoint store to read. */
  checkpoint: CrawlCheckpoint | undefined;
}>;

/**
 * Reads a crawl's checkpoint and resolves its window from it. With no
 * checkpoint store, as for a pipeline without incremental config, the
 * window is the run's own bounds.
 *
 * @param params.store - Where the checkpoint is kept, if anywhere.
 * @param params.key - The crawl's pipeline, drive, and scope.
 * @param params.options - The run's options.
 * @returns The window and the checkpoint.
 * @throws Whatever reading the checkpoint throws.
 */
export async function readCrawlStart(params: {
  store: CheckpointStore | undefined;
  key: CheckpointKey;
  options: EtlRunOptions;
}): Promise<CrawlStart> {
  const { store, options } = params;
  if (store === undefined) {
    return {
      window: resolveRunWindow({ options, checkpoint: undefined }),
      checkpoint: undefined,
    };
  }
  const stored = await store.read(params.key);
  const window = resolveRunWindow({ options, checkpoint: stored });
  return {
    window,
    checkpoint: {
      store,
      key: params.key,
      current: stored,
      canAdvance: isCrawlContiguousWithCheckpoint({
        windowSince: window.since,
        storedCheckpoint: stored,
      }),
    },
  };
}

/**
 * Moves a crawl's checkpoint past a page that finished loading, and writes
 * it, when the page's timestamps carry it forward (see
 * `getAdvancedCheckpoint`).
 *
 * @param options.checkpoint - The crawl's checkpoint before the page.
 * @param options.pageTimestamps - The timestamps of the page's connections.
 * @param options.syncedAt - When the run started.
 * @param options.pipelineRunId - Written with the checkpoint.
 * @returns The checkpoint as it now stands.
 * @throws Whatever writing the checkpoint throws.
 */
export async function advanceCrawlCheckpoint(options: {
  checkpoint: CrawlCheckpoint | undefined;
  pageTimestamps: readonly Date[];
  syncedAt: Date;
  pipelineRunId: EtlPipelineRunId;
}): Promise<CrawlCheckpoint | undefined> {
  const { checkpoint } = options;
  if (checkpoint === undefined || !checkpoint.canAdvance) {
    return checkpoint;
  }
  const nextCheckpoint = getAdvancedCheckpoint({
    current: checkpoint.current,
    pageTimestamps: options.pageTimestamps,
    syncedAt: options.syncedAt,
  });
  if (nextCheckpoint === undefined) {
    return checkpoint;
  }
  await checkpoint.store.write({
    ...checkpoint.key,
    highWaterMark: nextCheckpoint,
    pipelineRunId: options.pipelineRunId,
  });
  return { ...checkpoint, current: nextCheckpoint };
}
