import type { Dashboard } from "$/models/Dashboard/Dashboard";

/** How long opening an editor waits for a save that does not finish. */
const MAX_SAVE_WAIT_MS = 10_000;

let nextSequence = 0;
const latestEditorSequenceByDashboard = new Map<Dashboard.Id, number>();
const latestOperationByDashboard = new Map<Dashboard.Id, Promise<void>>();
const writeChainByDashboard = new Map<Dashboard.Id, Promise<void>>();

function _trackLatestOperation(
  options: Readonly<{
    dashboardId: Dashboard.Id;
    operation: Promise<void>;
    editorSequence?: number;
  }>,
): void {
  const { dashboardId, operation, editorSequence } = options;
  latestOperationByDashboard.set(dashboardId, operation);
  void operation.finally(() => {
    if (latestOperationByDashboard.get(dashboardId) === operation) {
      latestOperationByDashboard.delete(dashboardId);
    }
    if (
      editorSequence !== undefined &&
      latestEditorSequenceByDashboard.get(dashboardId) === editorSequence
    ) {
      latestEditorSequenceByDashboard.delete(dashboardId);
    }
  });
}

function _enqueueLatestSave<Prepared>(
  options: Readonly<{
    dashboardId: Dashboard.Id;
    prepare: () => Promise<Prepared | undefined>;
    commit: (prepared: Prepared, sequence: number) => Promise<void>;
  }>,
): void {
  const { dashboardId } = options;
  const sequence = ++nextSequence;
  latestEditorSequenceByDashboard.set(dashboardId, sequence);
  const priorWrite = writeChainByDashboard.get(dashboardId);
  const operation = (async () => {
    if (priorWrite !== undefined) {
      await priorWrite;
    }
    if (latestEditorSequenceByDashboard.get(dashboardId) !== sequence) {
      return;
    }
    const prepared = await options.prepare();
    if (
      prepared === undefined ||
      latestEditorSequenceByDashboard.get(dashboardId) !== sequence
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
    const currentWriteChain = writeChainByDashboard.get(dashboardId);
    if (currentWriteChain === undefined || currentWriteChain === priorWrite) {
      writeChainByDashboard.set(dashboardId, commit);
    }
    await commit;
    if (writeChainByDashboard.get(dashboardId) === commit) {
      writeChainByDashboard.delete(dashboardId);
    }
  })().catch(() => {
    // Preparation errors are reported by the caller; tracking stays settled.
  });
  _trackLatestOperation({ dashboardId, operation, editorSequence: sequence });
}

function _enqueueWrite<Result>(
  options: Readonly<{
    dashboardId: Dashboard.Id;
    write: () => Promise<Result>;
  }>,
): Promise<Result> {
  const { dashboardId, write } = options;
  const priorOperation = latestOperationByDashboard.get(dashboardId);
  const priorWrite = writeChainByDashboard.get(dashboardId);
  const run = (async () => {
    await Promise.allSettled([priorOperation, priorWrite]);
    return await write();
  })();
  const settled = run.then(
    () => {},
    () => {},
  );
  writeChainByDashboard.set(dashboardId, settled);
  void settled.finally(() => {
    if (writeChainByDashboard.get(dashboardId) === settled) {
      writeChainByDashboard.delete(dashboardId);
    }
  });
  _trackLatestOperation({ dashboardId, operation: settled });
  return run;
}

async function _waitForSaves(dashboardId: Dashboard.Id): Promise<void> {
  const latestSave = latestOperationByDashboard.get(dashboardId);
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
    const nextSave = latestOperationByDashboard.get(dashboardId);
    if (!hasTimedOut && nextSave !== undefined && nextSave !== pendingSave) {
      await waitForLatestSave(nextSave);
    }
  };
  await waitForLatestSave(latestSave);
  clearTimeout(timeoutId);
}

/**
 * Orders dashboard writes across the app session so concurrent saves and
 * appends do not overwrite each other. For example, editor autosaves can
 * supersede earlier preparations, while save-to-dashboard appends and editor
 * route loads wait for pending writes in order.
 */
export const DashboardSaveOrder = {
  /** Enqueues a latest-wins editor save for a dashboard. */
  enqueueLatestSave: _enqueueLatestSave,
  /** Enqueues a serialized write operation for a dashboard. */
  enqueueWrite: _enqueueWrite,
  /** Waits for pending writes for a dashboard to settle. */
  waitForSaves: _waitForSaves,
};
