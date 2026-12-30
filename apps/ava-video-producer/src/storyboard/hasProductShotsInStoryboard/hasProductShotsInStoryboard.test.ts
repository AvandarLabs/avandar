import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { storyboardSchema, type Storyboard } from "../schema/schema";
import { hasProductShotsInStoryboard } from "./hasProductShotsInStoryboard";

function _loadStoryboard(relativePath: string): Storyboard {
  const file = new URL(`../../../storyboards/${relativePath}`, import.meta.url);
  return storyboardSchema.parse(JSON.parse(readFileSync(file, "utf8")));
}

test("a storyboard with an avandar shot has product shots", () => {
  assert.equal(
    hasProductShotsInStoryboard(_loadStoryboard("cases.json")),
    true,
  );
});

test("a continuity beat with product content counts as a product shot", () => {
  const plan = _loadStoryboard("explainers/study-record-to-relationships.json");
  assert.equal(hasProductShotsInStoryboard(plan), true);
});

test("a storyboard of stage scenes only has no product shots", () => {
  assert.equal(
    hasProductShotsInStoryboard(_loadStoryboard("library.json")),
    false,
  );
});
