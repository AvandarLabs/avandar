import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildOverlayScript } from "../lib/overlay-script.mjs";
import { createFakeElement } from "./helpers/fake-element.mjs";
import { runOverlayInFakePage } from "./helpers/fake-overlay-page.mjs";

/**
 * Zooms an element in a 1600x1000 fake page, where the zoom frame and its
 * label are each drawn at `drawnSize`. Returns the error, if any, and how many
 * nodes the zoom left on screen.
 */
function _zoomAt({ drawnSize = { width: 400, height: 40 }, ...options }) {
  const { overlay, getNodes } = runOverlayInFakePage(
    buildOverlayScript("bug"),
    { drawnSize },
  );
  const id = "zoom-1";
  const getNumNodes = () => getNodes(id).length;
  try {
    overlay.zoomElement(createFakeElement({ tagName: "p" }), {
      id,
      ...options,
    });
    return { error: null, numNodes: getNumNodes() };
  } catch (error) {
    return { error, numNodes: getNumNodes() };
  }
}

describe("a zoom's place in the picture", () => {
  it("accepts a frame and label that touch the picture's edges", () => {
    assert.deepEqual(_zoomAt({ x: 0, y: 44, label: "Zoomed" }), {
      error: null,
      numNodes: 2,
    });
    assert.deepEqual(_zoomAt({ x: 1200, y: 960 }), {
      error: null,
      numNodes: 1,
    });
    assert.equal(_zoomAt({ x: 0, y: 0 }).error, null);
  });

  [
    { edge: "right", x: 1201, y: 100 },
    { edge: "bottom", x: 100, y: 961 },
    { edge: "left", x: -1, y: 100 },
    { edge: "top", x: 100, y: -1 },
  ].forEach(({ edge, x, y }) => {
    it(`rejects a frame cut off at the ${edge}, saying where it fits`, () => {
      const { error, numNodes } = _zoomAt({ x, y });
      assert.match(error?.message ?? "", /outside the 1600x1000 picture/);
      assert.match(error.message, /`at\.x` from 0 to 1200/);
      assert.match(error.message, /`at\.y` from 0 to 960/);
      assert.equal(numNodes, 0);
    });
  });

  it("rejects a frame cut off by part of a pixel, saying the next that fits", () => {
    const drawnSize = { width: 400.39, height: 40.25 };
    const right = _zoomAt({ x: 1200, y: 100, drawnSize });
    assert.match(right.error?.message ?? "", /`at\.x` from 0 to 1199/);
    assert.equal(right.numNodes, 0);
    const bottom = _zoomAt({ x: 100, y: 960, drawnSize });
    assert.match(bottom.error?.message ?? "", /`at\.y` from 0 to 959/);
    assert.equal(_zoomAt({ x: 1199, y: 959, drawnSize }).error, null);
    assert.equal(_zoomAt({ x: 1199.5, y: 959.5, drawnSize }).error, null);
  });

  it("rejects a label cut off at the top, though its frame fits", () => {
    const { error } = _zoomAt({ x: 100, y: 43, label: "Zoomed" });
    assert.match(error?.message ?? "", /label/);
    assert.match(error.message, /`at\.y` from 44 to 960/);
  });

  it("asks for a lower scale when the zoom fits nowhere", () => {
    const { error } = _zoomAt({
      x: 0,
      y: 0,
      scale: 5,
      drawnSize: { width: 1700, height: 90 },
    });
    assert.match(error?.message ?? "", /1700x90/);
    assert.match(error.message, /`scale` below 5/);
  });
});
