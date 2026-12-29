import type { FilmTextFitIssue } from "../../showcase/textFit/filmTextFit.types";

/** One shipped default or declared fixture evaluated by the catalog runner. */
export type CatalogFitFixture = {
  id: string;
  presetId: string;
  fixtureId: string;
  label: string;
  check: () => readonly FilmTextFitIssue[];
};

/** A failing example with its identity and a bounded set of fit issues. */
export type CatalogFitFailure = Omit<CatalogFitFixture, "check"> & {
  issues: readonly FilmTextFitIssue[];
};

/** Progress and failure counts for one draft revision's background check. */
export type CatalogFitSnapshot = {
  revision: string;
  total: number;
  checked: number;
  pending: number;
  failed: number;
  failedIds: string[];
  failedExamples: CatalogFitFailure[];
  isComplete: boolean;
};

/** Pluggable scheduler used to chunk background fit work asynchronously. */
export type CatalogFitScheduler = {
  schedule: (run: () => void) => number;
  cancel: (handle: number) => void;
};

/** Options passed when starting a revision-keyed catalog fit run. */
export type CatalogFitStartOptions = {
  revision: string;
  fixtures: readonly CatalogFitFixture[];
};

/** Revision-keyed runner that cancels superseded runs and drops stale jobs. */
export type CatalogFitRunner = {
  start: (options: Readonly<CatalogFitStartOptions>) => CatalogFitSnapshot;
  cancel: () => void;
  getSnapshot: () => CatalogFitSnapshot;
  getPendingJobCount: () => number;
};
