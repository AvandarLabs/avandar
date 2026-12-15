import { Buffer } from "node:buffer";
import type { CrawlMetricsRecorder } from "@etl/EtlEngine/crawlMetrics/crawlMetrics";
import type { WriteThrottle } from "@etl/EtlEngine/writeThrottle/createWriteThrottle";
import type {
  ListingsStore,
  ListingWithColumns,
  StoredListingRow,
} from "@etl/stores/EtlStores.types";

/** Rows per read and per write, so each request's URL and body stay small. */
export const LISTING_CHUNK_SIZE = 200;

/**
 * The most relation columns one write carries, so a page of wide datasets
 * still makes small requests. A listing with more columns than this is
 * written alone, since a listing and its columns are never split.
 */
export const COLUMNS_PER_WRITE = 5000;

/** Prepared relation row and columns alongside any previously stored row. */
export type PreparedRelation = ListingWithColumns &
  Readonly<{
    key: string;
    stored: StoredListingRow | undefined;
  }>;

/** How many JSON bytes a listing and its columns add to a write. */
function _measureWriteBytes(prepared: PreparedRelation): number {
  return Buffer.byteLength(
    JSON.stringify({ row: prepared.row, columns: prepared.columns }),
  );
}

type CountNextBatchOptions = {
  relations: readonly PreparedRelation[];
  writeBytes: readonly number[];
  start: number;
  byteBudget: number;
};

/**
 * How many relations, from `start`, the next write takes: at most
 * `LISTING_CHUNK_SIZE` listings, `COLUMNS_PER_WRITE` columns, and
 * `byteBudget` bytes, and always at least one, so a listing larger than a
 * cap is written alone rather than never. A listing and its columns are
 * never split.
 */
function _countNextBatch(args: CountNextBatchOptions): number {
  let count = 1;
  let columnCount = args.relations[args.start]?.columns.length ?? 0;
  let byteCount = args.writeBytes[args.start] ?? 0;
  /* oxlint-disable-next-line avandar/require-imperative-reason --
     Grows a chunk until it reaches a size limit */
  while (args.start + count < args.relations.length) {
    const candidateIndex = args.start + count;
    const candidateColumns =
      args.relations[candidateIndex]?.columns.length ?? 0;
    const candidateBytes = args.writeBytes[candidateIndex] ?? 0;
    const fits =
      count < LISTING_CHUNK_SIZE &&
      columnCount + candidateColumns <= COLUMNS_PER_WRITE &&
      byteCount + candidateBytes <= args.byteBudget;
    if (!fits) {
      break;
    }
    count += 1;
    columnCount += candidateColumns;
    byteCount += candidateBytes;
  }
  return count;
}

type WriteChangedRelationsOptions = {
  changedRelations: readonly PreparedRelation[];
  listings: ListingsStore;
  metrics: CrawlMetricsRecorder;
  writeThrottle: WriteThrottle;
};

/**
 * Writes changed relations in batches sized by the throttle's byte budget,
 * oldest connection first. A batch that fails transiently is retried from
 * the same relation under the smaller budget the failure leaves, so every
 * relation is written exactly once and in order. Each batch is one
 * transaction, so a failed batch wrote nothing.
 */
export async function writeChangedRelations(
  args: WriteChangedRelationsOptions,
): Promise<void> {
  const { changedRelations: relations, metrics, writeThrottle } = args;
  relations.forEach(({ columns }) => {
    metrics.count("columnsWritten", columns.length);
  });
  const writeBytes = relations.map(_measureWriteBytes);
  let start = 0;
  // Sequential on purpose: batches go oldest connection first, so a failure
  // partway leaves an oldest-first prefix of the page written, and each
  // write's time sets the next one's budget.
  while (start < relations.length) {
    const count = _countNextBatch({
      relations,
      writeBytes,
      start,
      byteBudget: writeThrottle.getByteBudget(),
    });
    const batch = relations.slice(start, start + count);
    try {
      await writeThrottle.timeWrite(() => {
        return metrics.time("loadWriteMs", () => {
          return args.listings.upsertListingsWithColumns(
            batch.map(({ row, columns }) => {
              return { row, columns };
            }),
          );
        });
      });
      metrics.count("writeBatches", 1);
      start += count;
    } catch (error: unknown) {
      await writeThrottle.waitAfterFailure(error);
    }
  }
}
