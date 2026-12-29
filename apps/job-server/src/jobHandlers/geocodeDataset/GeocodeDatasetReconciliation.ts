import type {
  GeocodeBatchRecord,
  GeocodeDatasetRun,
  GeocodeDatasetState,
  GeocodeStoreInspectOutcome,
  GeocodeSubmissionRecord,
  GeocodeTextDictionary,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

/** Authoritative accepted batch pending polling, tagged with its level. */
export type PendingAcceptedBatch = {
  level: number;
  batch: GeocodeBatchRecord;
};

type ValidatedAcceptedEntry = {
  submission: GeocodeSubmissionRecord;
  texts: string[];
};

function _decodeSubmissionTexts(
  options: Readonly<{
    submission: Readonly<GeocodeSubmissionRecord>;
    dictionary: Readonly<GeocodeTextDictionary>;
  }>,
): string[] | undefined {
  const { submission, dictionary } = options;
  if (submission.textRefs.length === 0) {
    return undefined;
  }
  const seenRefs = new Set<number>();
  const texts: string[] = [];
  const isValid = submission.textRefs.every((ref) => {
    if (seenRefs.has(ref)) {
      return false;
    }
    seenRefs.add(ref);
    const text = dictionary.textByRef.get(ref);
    const levels = dictionary.levelsByRef.get(ref);
    if (text === undefined || !levels?.has(submission.level)) {
      return false;
    }
    texts.push(text);
    return true;
  });
  return isValid ? texts : undefined;
}

function _validateAcceptedSubmission(
  options: Readonly<{
    submission: Readonly<GeocodeSubmissionRecord>;
    dictionary: Readonly<GeocodeTextDictionary>;
    seenBatchIds: Set<string>;
  }>,
): ValidatedAcceptedEntry | undefined {
  const { submission, dictionary, seenBatchIds } = options;
  const texts = _decodeSubmissionTexts({ submission, dictionary });
  const batchId = submission.providerBatchId;
  const deadlineAt = submission.deadlineAt;
  if (
    texts === undefined ||
    texts.length !== submission.lookupCount ||
    batchId === undefined ||
    batchId.trim().length === 0 ||
    seenBatchIds.has(batchId) ||
    deadlineAt === undefined ||
    !Number.isFinite(Date.parse(deadlineAt))
  ) {
    return undefined;
  }
  seenBatchIds.add(batchId);
  return {
    submission: { ...submission, textRefs: [...submission.textRefs] },
    texts,
  };
}

function _isValidReservedSubmission(
  options: Readonly<{
    submission: GeocodeSubmissionRecord;
    dictionary: Readonly<GeocodeTextDictionary>;
    reservedCount: number;
  }>,
): boolean {
  const texts = _decodeSubmissionTexts({
    submission: options.submission,
    dictionary: options.dictionary,
  });
  return (
    options.reservedCount <= 1 &&
    texts !== undefined &&
    texts.length === options.submission.lookupCount
  );
}

function _validateLedgerSubmissions(
  options: Readonly<{
    submissions: readonly GeocodeSubmissionRecord[];
    dictionary: Readonly<GeocodeTextDictionary>;
  }>,
): Map<string, ValidatedAcceptedEntry> | undefined {
  const acceptedById = new Map<string, ValidatedAcceptedEntry>();
  const seenBatchIds = new Set<string>();
  let reservedCount = 0;

  const allValid = options.submissions.every((submission) => {
    if (
      submission.status === "dispatching" ||
      submission.status === "ambiguous"
    ) {
      return false;
    }
    if (submission.status === "reserved") {
      reservedCount += 1;
      return _isValidReservedSubmission({
        submission,
        dictionary: options.dictionary,
        reservedCount,
      });
    }
    if (submission.status !== "accepted") {
      return true;
    }
    const validated = _validateAcceptedSubmission({
      submission,
      dictionary: options.dictionary,
      seenBatchIds,
    });
    if (validated === undefined) {
      return false;
    }
    acceptedById.set(submission.submissionId, validated);
    return true;
  });

  return allValid ? acceptedById : undefined;
}

function _isCheckpointConsistentWithLedger(
  options: Readonly<{
    stateBatches: readonly GeocodeBatchRecord[];
    acceptedById: ReadonlyMap<string, ValidatedAcceptedEntry>;
  }>,
): boolean {
  return options.stateBatches.every((batch) => {
    const ledgerEntry = options.acceptedById.get(batch.submissionId);
    if (ledgerEntry === undefined) {
      return false;
    }
    if (ledgerEntry.submission.providerBatchId !== batch.batchId) {
      return false;
    }
    if (ledgerEntry.texts.length !== batch.texts.length) {
      return false;
    }
    return ledgerEntry.texts.every((text, index) => {
      return batch.texts[index] === text;
    });
  });
}

function _reconcileInitialResultsByText(
  options: Readonly<{
    run: GeocodeDatasetRun;
    initialState: Readonly<GeocodeDatasetState>;
    acceptedById: ReadonlyMap<string, ValidatedAcceptedEntry>;
  }>,
): boolean {
  const { run, initialState, acceptedById } = options;
  const acceptedTexts = new Set<string>();
  const completeAcceptedTexts = new Set<string>();
  acceptedById.forEach(({ texts }) => {
    texts.forEach((text) => {
      acceptedTexts.add(text);
    });
    const isComplete = texts.every((text) => {
      return Object.hasOwn(initialState.resultsByText, text);
    });
    if (isComplete) {
      texts.forEach((text) => {
        completeAcceptedTexts.add(text);
      });
    }
  });
  const hasOnlyAcceptedKeys = Object.keys(initialState.resultsByText).every(
    (text) => {
      return acceptedTexts.has(text);
    },
  );
  if (!hasOnlyAcceptedKeys) {
    run.resultsByText = new Map();
    return false;
  }
  run.resultsByText = new Map(
    Object.entries(initialState.resultsByText).filter(([text]) => {
      return completeAcceptedTexts.has(text);
    }),
  );
  return true;
}

function _buildUncoveredTextSet(run: Readonly<GeocodeDatasetRun>): Set<string> {
  const uncoveredTexts = new Set<string>();
  run.context.payload.chains.forEach((chain, chainIndex) => {
    if (run.coveredByChainIndex.has(chainIndex)) {
      return;
    }
    chain.levels.forEach((entry) => {
      uncoveredTexts.add(entry.text);
    });
  });
  return uncoveredTexts;
}

function _buildPendingAcceptedEntries(
  options: Readonly<{
    run: Readonly<GeocodeDatasetRun>;
    acceptedById: ReadonlyMap<string, ValidatedAcceptedEntry>;
  }>,
): PendingAcceptedBatch[] {
  const uncoveredTexts = _buildUncoveredTextSet(options.run);
  const ordered = [...options.acceptedById.values()].sort((left, right) => {
    return left.submission.sequenceNo - right.submission.sequenceNo;
  });
  const pending: PendingAcceptedBatch[] = [];
  ordered.forEach(({ submission, texts }) => {
    const hasMissingResult = texts.some((text) => {
      return !options.run.resultsByText.has(text);
    });
    const servesUncoveredChain = texts.some((text) => {
      return uncoveredTexts.has(text);
    });
    if (hasMissingResult && servesUncoveredChain) {
      pending.push({
        level: submission.level,
        batch: {
          submissionId: submission.submissionId,
          batchId: submission.providerBatchId!,
          texts: [...texts],
          deadlineAt: submission.deadlineAt!,
          retryUsed: submission.retryUsed,
        },
      });
    }
  });
  return pending;
}

function _reconcileGeocodeRunWithInspect(
  options: Readonly<{
    run: GeocodeDatasetRun;
    inspect: Extract<GeocodeStoreInspectOutcome, { kind: "ok" }>;
    initialState?: Readonly<GeocodeDatasetState>;
  }>,
): "ok" | "reconciliationRequired" {
  const { run, inspect, initialState } = options;
  run.coveredByChainIndex = new Map(
    inspect.covered.map((entry) => {
      return [entry.chainIndex, entry];
    }),
  );
  run.submissions = inspect.submissions.map((sub) => {
    return { ...sub, textRefs: [...sub.textRefs] };
  });
  run.lookupCount = inspect.lookupCount;

  const acceptedById = _validateLedgerSubmissions({
    submissions: inspect.submissions,
    dictionary: run.dictionary,
  });
  if (acceptedById === undefined) {
    return "reconciliationRequired";
  }
  if (initialState !== undefined) {
    const checkpointMatches =
      _isCheckpointConsistentWithLedger({
        stateBatches: initialState.batches,
        acceptedById,
      }) && _reconcileInitialResultsByText({ run, initialState, acceptedById });
    if (!checkpointMatches) {
      return "reconciliationRequired";
    }
  }
  run.activeBatches = _buildPendingAcceptedEntries({ run, acceptedById }).map(
    (entry) => {
      return entry.batch;
    },
  );
  return "ok";
}

function _getPendingAcceptedBatches(
  run: Readonly<GeocodeDatasetRun>,
): PendingAcceptedBatch[] {
  const acceptedById = _validateLedgerSubmissions({
    submissions: run.submissions,
    dictionary: run.dictionary,
  });
  if (acceptedById === undefined) {
    return [];
  }
  return _buildPendingAcceptedEntries({ run, acceptedById });
}

/**
 * Reconciles a geocode run against the durable submission ledger and finds
 * accepted batches that still need polling.
 */
export const GeocodeDatasetReconciliation = {
  /**
   * Reconciles the run against an authoritative `store.inspect()` reply,
   * updating covered chains, submissions, lookup total, and active batches.
   * Returns `"reconciliationRequired"` on unresolved dispatches or conflicts.
   *
   * Called by `runGeocodeDataset` and `refreshGeocodeRunInspect`.
   */
  reconcileGeocodeRunWithInspect: _reconcileGeocodeRunWithInspect,
  /**
   * Returns all authoritative pending `accepted` batches across levels sorted
   * strictly by ascending `sequenceNo` that still lack complete results in
   * `run.resultsByText` and serve at least one uncovered chain.
   *
   * Called by `drainPendingAcceptedBatches` before reserving fresh work.
   */
  getPendingAcceptedBatches: _getPendingAcceptedBatches,
};
