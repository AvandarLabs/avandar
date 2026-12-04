import assert from "node:assert/strict";
import test from "node:test";
import {
  buildIncrementalCatalogSnapshot,
  getChangedOverrideItemIds,
} from "../catalogFitReport/catalogIncrementalHelpers";

test("getChangedOverrideItemIds detects only items whose override changed", () => {
  const previousOverrides = {
    "network-graph": {
      other: { video: { semantic: { color: { accent: "#111111" } } } },
    },
    "decision-fork": {
      other: { video: { semantic: { color: { accent: "#222222" } } } },
    },
  };
  const nextOverrides = {
    "network-graph": {
      other: { video: { semantic: { color: { accent: "#333333" } } } },
    },
    "decision-fork": {
      other: { video: { semantic: { color: { accent: "#222222" } } } },
    },
  };
  assert.deepEqual(
    getChangedOverrideItemIds({ previousOverrides, nextOverrides }),
    ["network-graph"],
  );
  const merged = buildIncrementalCatalogSnapshot({
    previousSnapshot: {
      revision: "rev-1",
      total: 869,
      checked: 869,
      pending: 0,
      failed: 2,
      failedIds: ["network-graph:default", "decision-fork:dense"],
      failedExamples: [
        {
          id: "network-graph:default",
          presetId: "network-graph",
          fixtureId: "default",
          label: "Network Graph (default)",
          issues: [],
        },
        {
          id: "decision-fork:dense",
          presetId: "decision-fork",
          fixtureId: "dense",
          label: "Decision Fork (dense)",
          issues: [],
        },
      ],
      isComplete: true,
    },
    updatedPresetIds: ["network-graph"],
    updatedFailures: [],
    revision: "rev-2",
  });
  assert.equal(merged.revision, "rev-2");
  assert.equal(merged.failed, 1);
  assert.deepEqual(merged.failedIds, ["decision-fork:dense"]);
  assert.equal(merged.checked, 869);
  assert.equal(merged.pending, 0);
});
