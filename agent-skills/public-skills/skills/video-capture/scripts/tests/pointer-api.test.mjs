import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createPointerApi } from "../lib/segment/pointer-api.mjs";

const VIEWPORT = { width: 800, height: 600 };

/**
 * Creates the pointer helpers over fakes. The target is 600x3000 at the top
 * of the page, and a trial hover scrolls it up by `hoverScroll` pixels.
 */
function _createFakePointer({ hoverScroll }) {
  const hovers = [];
  const overlayCalls = [];
  let scrollTop = 0;
  const locator = {
    scrollIntoViewIfNeeded: async () => {},
    boundingBox: async () => {
      return { x: 0, y: -scrollTop, width: 600, height: 3000 };
    },
    hover: async (options) => {
      hovers.push(options);
      scrollTop = hoverScroll;
    },
    evaluate: async () => ({ left: 0, top: 0 }),
    click: async () => {},
  };
  const pointer = createPointerApi({
    name: "one",
    viewport: VIEWPORT,
    page: { waitForTimeout: async () => {} },
    now: () => 0,
    callOverlay: async (...args) => {
      overlayCalls.push(args);
    },
    state: { unexpectedPages: [], clicks: [] },
    overlayState: { update: async () => {} },
  });
  const getEffectPoint = () => {
    const [, x, y] = overlayCalls.find(([method]) => method === "clickEffect");
    return { x, y };
  };
  return { pointer, locator, hovers, overlayCalls, getEffectPoint };
}

describe("createPointerApi", () => {
  it("draws the click effect where a position lands after it scrolls into view", async () => {
    const fake = _createFakePointer({ hoverScroll: 2200 });
    const position = { x: 100, y: 2500 };
    await fake.pointer.click(fake.locator, { position });
    assert.deepEqual(fake.getEffectPoint(), { x: 100, y: 300 });
    // Forced, so a disabled target that ignores the pointer never times out.
    assert.deepEqual(fake.hovers, [{ trial: true, force: true, position }]);
  });

  it("draws the click effect in the visible part of a tall element", async () => {
    const fake = _createFakePointer({ hoverScroll: 0 });
    await fake.pointer.click(fake.locator);
    assert.deepEqual(fake.getEffectPoint(), { x: 300, y: 300 });
  });

  it("throws before drawing when the point stays outside the viewport", async () => {
    const fake = _createFakePointer({ hoverScroll: 0 });
    await assert.rejects(
      () => fake.pointer.moveTo(fake.locator, { position: { x: 1, y: 2500 } }),
      /outside the visible viewport/,
    );
    assert.deepEqual(fake.overlayCalls, []);
  });
});
