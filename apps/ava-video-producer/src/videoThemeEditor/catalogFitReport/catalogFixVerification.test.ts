import assert from "node:assert/strict";
import test from "node:test";
import { startCatalogFixVerification } from "./catalogFixVerification";

test("catalog fix verification schedules checks and cancels stale work", () => {
  const jobs = new Map<number, () => void>();
  let nextId = 0;
  let checks = 0;
  let complete = 0;
  const cancel = startCatalogFixVerification({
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
  });
  assert.equal(checks, 0);
  cancel();
  for (const job of jobs.values()) {
    job();
  }
  assert.equal(checks, 0);
  assert.equal(complete, 0);
});
