import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createAnnotationApi,
  createClearHandler,
} from "../lib/segment/annotation-api.mjs";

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

describe("shot.box", () => {
  it("is blue in pr mode unless the scene picks a tone", async () => {
    const rect = { x: 10, y: 10, width: 100, height: 20 };
    const state = { marks: [], unexpectedPages: [] };
    const { box } = createAnnotationApi({
      name: "after",
      mode: "pr",
      viewport: { width: 1600, height: 1000 },
      page: {},
      now: () => 0,
      nextId: () => "box-1",
      state,
    });
    const locator = {
      scrollIntoViewIfNeeded: async () => {},
      boundingBox: async () => rect,
      evaluate: async () => ({ handled: true, rect }),
    };

    await box(locator, "New button");
    await box(locator, "Should be 1 open", { tone: "problem" });

    assert.deepEqual(
      state.marks.map(({ tone }) => tone),
      ["info", "problem"],
    );
  });
});
