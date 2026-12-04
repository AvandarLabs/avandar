/**
 * Behavioral tests for the revision-keyed background catalog report: progress
 * counts, superseded revisions, and the issues kept per failing example.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createCatalogFitRunner } from "../catalogFitReport/createCatalogFitRunner";
import {
  makeCatalogTestFixture,
  makeManualCatalogScheduler,
  OVERFLOW_ISSUE,
} from "./fontFitTestHelpers";

test("background catalog report tracks checked, pending, and failed fixture counts", () => {
  const manual = makeManualCatalogScheduler();
  const updates: Array<{ checked: number; pending: number; failed: number }> =
    [];
  const runner = createCatalogFitRunner({
    chunkSize: 2,
    scheduler: manual.scheduler,
    onUpdate: (snapshot) => {
      updates.push({
        checked: snapshot.checked,
        pending: snapshot.pending,
        failed: snapshot.failed,
      });
    },
  });
  const started = runner.start({
    revision: "rev-1",
    fixtures: [
      makeCatalogTestFixture({ id: "a", passes: true }),
      makeCatalogTestFixture({ id: "b", passes: false }),
      makeCatalogTestFixture({ id: "c", passes: true }),
    ],
  });
  assert.deepEqual(
    {
      checked: started.checked,
      pending: started.pending,
      failed: started.failed,
    },
    { checked: 0, pending: 3, failed: 0 },
  );
  assert.equal(manual.flushNext(), true);
  assert.deepEqual(updates.at(-1), { checked: 2, pending: 1, failed: 1 });
  assert.equal(manual.flushNext(), true);
  assert.deepEqual(updates.at(-1), { checked: 3, pending: 0, failed: 1 });
  assert.equal(runner.getSnapshot().isComplete, true);
});

test("background catalog report cancels superseded revisions and removes stale jobs", () => {
  const manual = makeManualCatalogScheduler();
  const seenRevisions: string[] = [];
  let staleChecksRun = 0;
  const onStale = () => {
    staleChecksRun += 1;
  };
  const runner = createCatalogFitRunner({
    chunkSize: 1,
    scheduler: manual.scheduler,
    onUpdate: (snapshot) => {
      seenRevisions.push(snapshot.revision);
    },
  });
  runner.start({
    revision: "rev-old",
    fixtures: [
      makeCatalogTestFixture({ id: "old-1", passes: false, onCheck: onStale }),
      makeCatalogTestFixture({ id: "old-2", passes: false, onCheck: onStale }),
    ],
  });
  assert.equal(manual.queue.size, 1);
  runner.start({
    revision: "rev-new",
    fixtures: [makeCatalogTestFixture({ id: "new-1", passes: true })],
  });
  assert.equal(manual.queue.size, 1);
  assert.equal(runner.getPendingJobCount(), 1);
  assert.equal(manual.flushNext(), true);
  assert.equal(staleChecksRun, 0);
  assert.deepEqual(seenRevisions, ["rev-new"]);
  assert.equal(runner.getSnapshot().failed, 0);
  assert.equal(runner.getPendingJobCount(), 0);
});

test("catalog snapshot retains at most three issues per failing example", () => {
  const manual = makeManualCatalogScheduler();
  const runner = createCatalogFitRunner({
    scheduler: manual.scheduler,
    onUpdate: () => {},
  });
  runner.start({
    revision: "evidence",
    fixtures: [
      {
        id: "motion:default",
        presetId: "motion",
        fixtureId: "default",
        label: "Motion (default)",
        check: () => {
          return [
            OVERFLOW_ISSUE,
            OVERFLOW_ISSUE,
            OVERFLOW_ISSUE,
            OVERFLOW_ISSUE,
          ];
        },
      },
    ],
  });
  manual.flushNext();
  assert.equal(runner.getSnapshot().failedExamples[0]?.issues.length, 3);
});
