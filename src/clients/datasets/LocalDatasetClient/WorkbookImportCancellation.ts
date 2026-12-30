import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const activeImports = new Map<Dataset.Id, Set<AbortController>>();

/** Tracks workbook preparation and loading until its lease is released. */
function beginWorkbookImport(datasetId: Dataset.Id): {
  signal: AbortSignal;
  finish: () => void;
} {
  const controller = new AbortController();
  const active = activeImports.get(datasetId) ?? new Set<AbortController>();
  active.add(controller);
  activeImports.set(datasetId, active);
  return {
    signal: controller.signal,
    finish: (): void => {
      active.delete(controller);
      if (!active.size && activeImports.get(datasetId) === active) {
        activeImports.delete(datasetId);
      }
    },
  };
}

/** Cancels imports already requested in this tab before an explicit drop. */
function cancelWorkbookImports(datasetId: Dataset.Id): void {
  activeImports.get(datasetId)?.forEach((controller) => {
    controller.abort();
  });
}

/**
 * In-tab workbook import abort controllers.
 *
 * Called only by `localDatasetMutations`. `StartXlsxImport` types the tracked
 * import handle this module returns.
 */
export const WorkbookImportCancellation = {
  /** Tracks workbook preparation and loading until its lease is released. */
  beginWorkbookImport,

  /** Cancels imports already requested in this tab before an explicit drop. */
  cancelWorkbookImports,
};
