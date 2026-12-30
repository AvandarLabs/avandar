import type { DataPage } from "$/models/DataPage/DataPage";

/** How long opening an editor waits for a save that does not finish. */
const MAX_SAVE_WAIT_MS = 10_000;

let nextSequence = 0;
const latestEditorSequenceByDataPage = new Map<DataPage.Id, number>();
const latestOperationByDataPage = new Map<DataPage.Id, Promise<void>>();
const writeChainByDataPage = new Map<DataPage.Id, Promise<void>>();

function _trackLatestOperation(
  options: Readonly<{
    dataPageId: DataPage.Id;
    operation: Promise<void>;
    editorSequence?: number;
  }>,
): void {
  const { dataPageId, operation, editorSequence } = options;
  latestOperationByDataPage.set(dataPageId, operation);
  void operation.finally(() => {
    if (latestOperationByDataPage.get(dataPageId) === operation) {
      latestOperationByDataPage.delete(dataPageId);
    }
    if (
      editorSequence !== undefined &&
      latestEditorSequenceByDataPage.get(dataPageId) === editorSequence
    ) {
      latestEditorSequenceByDataPage.delete(dataPageId);
    }
  });
}

function _enqueueLatestSave<Prepared>(
  options: Readonly<{
    dataPageId: DataPage.Id;
    prepare: () => Promise<Prepared | undefined>;
    commit: (prepared: Prepared, sequence: number) => Promise<void>;
  }>,
): void {
  const { dataPageId } = options;
  const sequence = ++nextSequence;
  latestEditorSequenceByDataPage.set(dataPageId, sequence);
  const priorWrite = writeChainByDataPage.get(dataPageId);
  const operation = (async () => {
    if (priorWrite !== undefined) {
      await priorWrite;
    }
    if (latestEditorSequenceByDataPage.get(dataPageId) !== sequence) {
      return;
    }
    const prepared = await options.prepare();
    if (
      prepared === undefined ||
      latestEditorSequenceByDataPage.get(dataPageId) !== sequence
    ) {
      return;
    }
    const commit = (async () => {
      try {
        await options.commit(prepared, sequence);
      } catch {
        // Commit errors are handled by the caller's mutation hook.
      }
    })();
    const currentWriteChain = writeChainByDataPage.get(dataPageId);
    if (currentWriteChain === undefined || currentWriteChain === priorWrite) {
      writeChainByDataPage.set(dataPageId, commit);
    }
    await commit;
    if (writeChainByDataPage.get(dataPageId) === commit) {
      writeChainByDataPage.delete(dataPageId);
    }
  })().catch(() => {
    // Preparation errors are reported by the caller; tracking stays settled.
  });
  _trackLatestOperation({ dataPageId, operation, editorSequence: sequence });
}

function _enqueueWrite<Result>(
  options: Readonly<{
    dataPageId: DataPage.Id;
    write: () => Promise<Result>;
  }>,
): Promise<Result> {
  const { dataPageId, write } = options;
  const priorOperation = latestOperationByDataPage.get(dataPageId);
  const priorWrite = writeChainByDataPage.get(dataPageId);
  const run = (async () => {
    await Promise.allSettled([priorOperation, priorWrite]);
    return await write();
  })();
  const settled = run.then(
    () => {},
    () => {},
  );
  writeChainByDataPage.set(dataPageId, settled);
  void settled.finally(() => {
    if (writeChainByDataPage.get(dataPageId) === settled) {
      writeChainByDataPage.delete(dataPageId);
    }
  });
  _trackLatestOperation({ dataPageId, operation: settled });
  return run;
}

async function _waitForSaves(dataPageId: DataPage.Id): Promise<void> {
  const latestSave = latestOperationByDataPage.get(dataPageId);
  if (latestSave === undefined) {
    return;
  }
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  let hasTimedOut = false;
  const timeout = new Promise<void>((resolve) => {
    timeoutId = setTimeout(() => {
      hasTimedOut = true;
      resolve();
    }, MAX_SAVE_WAIT_MS);
  });
  const waitForLatestSave = async (
    pendingSave: Promise<void>,
  ): Promise<void> => {
    await Promise.race([Promise.allSettled([pendingSave]), timeout]);
    const nextSave = latestOperationByDataPage.get(dataPageId);
    if (!hasTimedOut && nextSave !== undefined && nextSave !== pendingSave) {
      await waitForLatestSave(nextSave);
    }
  };
  await waitForLatestSave(latestSave);
  clearTimeout(timeoutId);
}

/**
 * Orders data page writes across the app session so concurrent saves and
 * appends do not overwrite each other. For example, editor autosaves can
 * supersede earlier preparations, while save-to-data-page appends and editor
 * route loads wait for pending writes in order.
 */
export const DataPageSaveOrder = {
  /** Enqueues a latest-wins editor save for a data page. */
  enqueueLatestSave: _enqueueLatestSave,
  /** Enqueues a serialized write operation for a data page. */
  enqueueWrite: _enqueueWrite,
  /** Waits for pending writes for a data page to settle. */
  waitForSaves: _waitForSaves,
};
