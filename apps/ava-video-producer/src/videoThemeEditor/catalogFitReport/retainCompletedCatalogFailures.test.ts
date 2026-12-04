import assert from "node:assert/strict";
import test from "node:test";
import { retainCompletedCatalogFailures } from "./retainCompletedCatalogFailures";
import type { CatalogFitSnapshot } from "./catalogFitReport.types";

test("progress retains the previous completed failures and identical completions keep their identity", () => {
  const failures = [
    { id: "a", presetId: "p", fixtureId: "a", label: "A", issues: [] },
  ];
  const snapshot: CatalogFitSnapshot = {
    revision: "r",
    total: 2,
    checked: 1,
    pending: 1,
    failed: 1,
    failedIds: ["a"],
    failedExamples: [],
    isComplete: false,
  };
  assert.equal(retainCompletedCatalogFailures(failures, snapshot), failures);
  assert.equal(
    retainCompletedCatalogFailures(failures, {
      ...snapshot,
      isComplete: true,
      failedExamples: structuredClone(failures),
    }),
    failures,
  );
  assert.deepEqual(
    retainCompletedCatalogFailures(failures, {
      ...snapshot,
      isComplete: true,
      failedExamples: [],
    }),
    [],
  );
});
