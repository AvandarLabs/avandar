import assert from "node:assert/strict";
import { describe, it } from "node:test";
import vm from "node:vm";
import { createOverlayState } from "../lib/segment/page-guards.mjs";

/** A page that runs its init scripts, in a given order, on each load. */
function _createFakePage() {
  const initScripts = [];
  return {
    addInitScript: async (script, arg) => {
      initScripts.push(`(${script})(${JSON.stringify(arg)})`);
    },
    load: ({ isReversed = false, isTopWindow = true } = {}) => {
      const window = {};
      window.self = window;
      window.top = isTopWindow ? window : {};
      const scripts = isReversed ? [...initScripts].reverse() : initScripts;
      scripts.forEach((script) => {
        vm.runInNewContext(script, { window });
      });
      return structuredClone(window.__videoCaptureSeed);
    },
  };
}

describe("createOverlayState", () => {
  it("seeds later pages with the newest caption and cursor in any script order", async () => {
    const page = _createFakePage();
    const overlayState = createOverlayState(page);
    const caption = { html: "Saved", step: null, position: "bottom" };
    await overlayState.update({ cursor: { x: 1, y: 2 } });
    await overlayState.update({ caption });

    const newestSeed = { version: 2, caption, cursor: { x: 1, y: 2 } };
    assert.deepEqual(page.load(), newestSeed);
    assert.deepEqual(page.load({ isReversed: true }), newestSeed);
    assert.deepEqual(overlayState.get(), { caption, cursor: { x: 1, y: 2 } });
  });

  it("keeps a cleared caption cleared on later pages", async () => {
    const page = _createFakePage();
    const overlayState = createOverlayState(page);
    await overlayState.update({
      caption: { html: "Saved", step: null, position: "bottom" },
    });
    await overlayState.update({ caption: null });
    assert.equal(page.load().caption, null);
  });

  it("seeds nothing in an iframe", async () => {
    const page = _createFakePage();
    await createOverlayState(page).update({ cursor: { x: 1, y: 2 } });
    assert.equal(page.load({ isTopWindow: false }), undefined);
  });
});
