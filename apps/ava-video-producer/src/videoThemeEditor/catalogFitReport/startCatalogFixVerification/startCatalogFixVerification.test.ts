import assert from "node:assert/strict";
import test from "node:test";
import { startCatalogFixVerification } from "./startCatalogFixVerification";

test("catalog fix verification schedules checks and cancels stale work", () => {
  const jobs = new Map<number, () => void>();
  let nextId = 0;
  let checks = 0;
  let complete = 0;
  const options: Parameters<typeof startCatalogFixVerification>[0] = {
    scheduler: {
      schedule: (run) => {
        const id = ++nextId;
        jobs.set(id, run);
        return id;
      },
      cancel: (id) => {
        jobs.delete(id);
      },
    },
    fixtures: [
      {
        id: "a",
        presetId: "motion",
        fixtureId: "default",
        label: "Motion",
        check: () => {
          checks += 1;
          return [];
        },
      },
    ],
    onComplete: () => {
      complete += 1;
    },
  };
  startCatalogFixVerification(options);
  assert.equal(checks, 0);
  const firstJob = jobs.get(1);
  assert.ok(firstJob);
  firstJob();
  assert.equal(checks, 1);
  assert.equal(complete, 1);

  const cancel = startCatalogFixVerification(options);
  const staleJob = jobs.get(2);
  assert.ok(staleJob);
  cancel();
  assert.equal(jobs.has(2), false);
  staleJob();
  assert.equal(checks, 1);
  assert.equal(complete, 1);
});
