import assert from "node:assert/strict";
import test from "node:test";
import { getCountText } from "./getCountText";

[
  { unit: "records", one: "1 record" },
  { unit: "case records", one: "1 case record" },
  { unit: "databases", one: "1 database" },
  { unit: "entries", one: "1 entry" },
  { unit: "boxes", one: "1 box" },
  { unit: "batches", one: "1 batch" },
  { unit: "caches", one: "1 cache" },
  { unit: "statuses", one: "1 status" },
  { unit: "aliases", one: "1 alias" },
  { unit: "series", one: "1 series" },
  { unit: "status", one: "1 status" },
  { unit: "people", one: "1 people" },
].forEach(({ unit, one }) => {
  test(`one of "${unit}" is "${one}", and no other count changes them`, () => {
    assert.equal(getCountText({ value: 1, unit }), one);
    [0, 2, 8].forEach((value) => {
      assert.equal(getCountText({ value, unit }), `${value} ${unit}`);
    });
  });
});
