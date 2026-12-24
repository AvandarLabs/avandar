import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createClearHandler } from "../lib/segment/annotation-api.mjs";

describe("createClearHandler", () => {
  it("closes the caption log and clears caption state when caption is not kept", async () => {
    const calls = [];
    let numCloses = 0;
    let numCaptionClears = 0;
    const clear = createClearHandler({
      captionLog: { close: () => (numCloses += 1) },
      callOverlay: async (...args) => calls.push(args),
      onCaptionClear: () => {
        numCaptionClears += 1;
      },
    });

    await clear({ keep: [] });

    assert.equal(numCloses, 1);
    assert.equal(numCaptionClears, 1);
    assert.deepEqual(calls, [
      ["caption", null, null, "bottom"],
      ["clear", []],
    ]);
  });

  it("keeps the caption log open when keep includes caption", async () => {
    const calls = [];
    let numCloses = 0;
    let numCaptionClears = 0;
    const clear = createClearHandler({
      captionLog: { close: () => (numCloses += 1) },
      callOverlay: async (...args) => calls.push(args),
      onCaptionClear: () => {
        numCaptionClears += 1;
      },
    });

    await clear();

    assert.equal(numCloses, 0);
    assert.equal(numCaptionClears, 0);
    assert.deepEqual(calls, [["clear", ["caption"]]]);
  });
});
