/**
 * Unit tests for `runGeocodeDataset` false-progress stop boundaries, verifying
 * zero handler calls after `reportProgress` returns `false` at every boundary.
 */
import { createGeocodeBatchProviderError } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import {
  createRunGeocodeDatasetHarness,
  makeChain,
  makeFoundLookup,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
import { describe, expect, it } from "vitest";
import type { RunGeocodeDatasetHarness } from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";

type StopSnapshot = {
  events: number;
  posts: number;
  reads: number;
  saves: number;
  charges: number;
  writes: number;
};

type ProgressStopCase = {
  label: string;
  stopCall: number;
  pending: number;
  failFirstRead: boolean;
  rejectPost: boolean;
  keys: number;
};

const FALSE_PROGRESS_CASES: ProgressStopCase[] = [
  {
    label: "before reserve",
    stopCall: 1,
    pending: 0,
    failFirstRead: false,
    rejectPost: false,
    keys: 1,
  },
  {
    label: "before authorize",
    stopCall: 2,
    pending: 0,
    failFirstRead: false,
    rejectPost: false,
    keys: 1,
  },
  {
    label: "after accepted POST",
    stopCall: 3,
    pending: 0,
    failFirstRead: false,
    rejectPost: false,
    keys: 1,
  },
  {
    label: "after rejected POST",
    stopCall: 3,
    pending: 0,
    failFirstRead: false,
    rejectPost: true,
    keys: 1,
  },
  {
    label: "before first poll GET",
    stopCall: 4,
    pending: 1,
    failFirstRead: false,
    rejectPost: false,
    keys: 1,
  },
  {
    label: "after pending GET",
    stopCall: 5,
    pending: 1,
    failFirstRead: false,
    rejectPost: false,
    keys: 1,
  },
  {
    label: "before retry poll GET",
    stopCall: 6,
    pending: 0,
    failFirstRead: true,
    rejectPost: false,
    keys: 1,
  },
  {
    label: "after ready GET",
    stopCall: 5,
    pending: 0,
    failFirstRead: false,
    rejectPost: false,
    keys: 1,
  },
  {
    label: "between write chunks",
    stopCall: 7,
    pending: 0,
    failFirstRead: false,
    rejectPost: false,
    keys: 1_002,
  },
];

function _snapshotCounts(harness: RunGeocodeDatasetHarness): StopSnapshot {
  return {
    events: harness.ledger.events.length,
    posts: harness.fakeProvider.postAttempts.length,
    reads: harness.fakeProvider.readBatchIds.length,
    saves: harness.savedStates.length,
    charges: harness.ledger.usageCharges,
    writes: harness.ledger.upsertChunkSizes.length,
  };
}

function _callsAfterSnapshot(
  options: Readonly<{
    harness: RunGeocodeDatasetHarness;
    before: StopSnapshot;
  }>,
): string[] {
  const { harness, before } = options;
  const after = _snapshotCounts(harness);
  const diffs: string[] = [];
  if (after.events > before.events) {
    diffs.push(...harness.ledger.events.slice(before.events));
  }
  if (after.posts > before.posts) {
    diffs.push(`posts+${after.posts - before.posts}`);
  }
  if (after.reads > before.reads) {
    diffs.push(`reads+${after.reads - before.reads}`);
  }
  if (after.saves > before.saves) {
    diffs.push(`saves+${after.saves - before.saves}`);
  }
  if (after.charges > before.charges) {
    diffs.push(`charges+${after.charges - before.charges}`);
  }
  if (after.writes > before.writes) {
    diffs.push(`writes+${after.writes - before.writes}`);
  }
  return diffs;
}

describe("runGeocodeDataset false-progress stop boundaries", () => {
  it.each(FALSE_PROGRESS_CASES)(
    "stops immediately with zero callsAfterStop when reportProgress returns false $label",
    async ({ stopCall, pending, failFirstRead, rejectPost, keys }) => {
      const chains = Array.from({ length: keys }, (_unused, idx) => {
        return makeChain({
          addressKey: `k-${idx}`,
          levels: [{ level: 0, text: "Shared Text" }],
        });
      });
      let progressCalls = 0;
      let readCalls = 0;
      let snapshot: StopSnapshot | undefined;
      const harness = createRunGeocodeDatasetHarness({
        chains,
        pendingPollsBeforeReady: pending,
        resultsByText: new Map([
          ["Shared Text", makeFoundLookup("Shared Text")],
        ]),
        providerOverrides: {
          submitBatch: rejectPost
            ? async () => {
                throw createGeocodeBatchProviderError({
                  code: "geoapify_refused",
                  classification: "refused",
                });
              }
            : undefined,
          readBatch: failFirstRead
            ? async () => {
                readCalls += 1;
                if (readCalls === 1) {
                  throw createGeocodeBatchProviderError({
                    code: "geoapify_network_error",
                    classification: "read_failed",
                  });
                }
                return [makeFoundLookup("Shared Text")];
              }
            : undefined,
        },
        reportProgress: async (progress) => {
          progressCalls += 1;
          harness.progressReports.push({ ...progress });
          if (progressCalls === stopCall) {
            snapshot = _snapshotCounts(harness);
            return false;
          }
          return true;
        },
      });

      const outcome = await harness.run();

      expect(outcome).toEqual({ status: "cancelled" });
      expect(snapshot).toBeDefined();
      expect(_callsAfterSnapshot({ harness, before: snapshot! })).toEqual([]);
    },
  );
});
