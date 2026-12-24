import type { FilmTextFitIssue } from "../../showcase/textFit/filmTextFit.types";
import type {
  CatalogFitFixture,
  CatalogFitScheduler,
} from "../catalogFitReport/catalogFitReport.types";

/** A scheduler whose queued jobs run only when a test flushes them. */
export type ManualScheduler = {
  queue: Map<number, () => void>;
  scheduler: CatalogFitScheduler;
  flushNext: () => boolean;
};

/** A word overflowing a decision-fork condition card. */
export const OVERFLOW_ISSUE: FilmTextFitIssue = {
  item: "shared-object-handoff",
  scopePath: "stock:decision-fork",
  slotId: "branches.0.condition",
  field: "input.branches.0.condition",
  fieldPath: ["input", "branches", 0, "condition"],
  tokenPath: "text.graphic.choice",
  fontId: "jetbrainsMono",
  instanceId: "400",
  reason: "word-overflow",
  message: "Text exceeds slot width",
  required: 148.5,
  available: 120,
};

/** A catalog fixture that passes or fails with `OVERFLOW_ISSUE`. */
export function makeCatalogTestFixture(
  options: Readonly<{ id: string; passes: boolean; onCheck?: () => void }>,
): CatalogFitFixture {
  return {
    id: options.id,
    label: options.id.toUpperCase(),
    presetId: options.id,
    fixtureId: "default",
    check: () => {
      options.onCheck?.();
      return options.passes ? [] : [OVERFLOW_ISSUE];
    },
  };
}

/** Creates a scheduler that runs queued jobs one at a time on demand. */
export function makeManualCatalogScheduler(): ManualScheduler {
  const queue = new Map<number, () => void>();
  let nextHandle = 1;
  return {
    queue,
    scheduler: {
      schedule: (run: () => void): number => {
        const handle = nextHandle;
        nextHandle += 1;
        queue.set(handle, run);
        return handle;
      },
      cancel: (handle: number): void => {
        queue.delete(handle);
      },
    },
    flushNext: (): boolean => {
      const first = queue.entries().next();
      if (first.done) {
        return false;
      }
      const [handle, run] = first.value;
      queue.delete(handle);
      run();
      return true;
    },
  };
}
