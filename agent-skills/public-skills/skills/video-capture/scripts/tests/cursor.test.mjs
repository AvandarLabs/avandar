import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildOverlayScript } from "../lib/overlay-script.mjs";
import { runOverlayInFakePage } from "./helpers/fake-overlay-page.mjs";

describe("the click effect in bug mode", () => {
  it("removes the clicked element's highlight while the page's clock is paused", () => {
    const page = runOverlayInFakePage(buildOverlayScript("bug"));
    const getHighlights = () => {
      return page.host.shadow
        .getDescendants()
        .filter((node) => node.className?.startsWith("vc-highlight"));
    };
    page.pauseClock();
    page.overlay.clickEffect(40, 40, { x: 20, y: 20, width: 40, height: 40 });
    assert.equal(getHighlights().length, 1);
    page.runTimers();
    assert.equal(getHighlights().length, 0);
  });
});
