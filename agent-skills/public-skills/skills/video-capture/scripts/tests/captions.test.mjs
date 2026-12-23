import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildOverlayScript } from "../lib/overlay-script.mjs";
import { runOverlayInFakePage } from "./helpers/fake-overlay-page.mjs";

/** The lower part of the fake page, where a caption sits by default. */
const LOWER_RECT = { x: 0, y: 800, width: 1600, height: 200 };

describe("a caption, while the page's clock is paused", () => {
  it("shows again at the top after making way for what is in focus", () => {
    const page = runOverlayInFakePage(buildOverlayScript("bug"));
    page.overlay.caption("Saved");
    page.pauseClock();
    page.overlay.focus("click", LOWER_RECT);
    page.runTimers();
    const [caption] = page.getNodes("caption");
    assert.equal(caption.dataset.placement, "top");
    assert.equal(caption.style.opacity, "1");
  });

  it("sits at the bottom once a click there is no longer in focus", () => {
    const page = runOverlayInFakePage(buildOverlayScript("bug"));
    page.pauseClock();
    page.overlay.focus("click", LOWER_RECT, 2500);
    page.runTimers();
    page.overlay.caption("Saved");
    const [caption] = page.getNodes("caption");
    assert.equal(caption.dataset.placement, "bottom");
  });
});
