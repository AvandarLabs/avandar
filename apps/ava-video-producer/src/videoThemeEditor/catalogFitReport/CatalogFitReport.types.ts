/**
 * Shared types for revision-keyed background catalog text-fit reporting.
 */

/** One shipped default or declared fixture check in the background catalog. */
export type CatalogFitFixture = {
  id: string;
  label: string;
  check: () => boolean;
};

/** Progress counts for one draft revision across shipped catalog fixtures. */
export type CatalogFitSnapshot = {
  revision: string;
  total: number;
  checked: number;
  pending: number;
  failed: number;
  failedIds: readonly string[];
  isComplete: boolean;
};

/** Injectable chunk scheduler used to keep UI controls responsive. */
export type CatalogFitScheduler = {
  schedule: (run: () => void) => number;
  cancel: (handle: number) => void;
};

/** Controller that runs, updates, and cancels revision-keyed catalog jobs. */
export type CatalogFitRunner = {
  start: (
    options: Readonly<{
      revision: string;
      fixtures: readonly CatalogFitFixture[];
    }>,
  ) => CatalogFitSnapshot;
  cancel: () => void;
  getSnapshot: () => CatalogFitSnapshot;
  getPendingJobCount: () => number;
};
