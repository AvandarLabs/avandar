import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildOverlayScript } from "../lib/overlay-script.mjs";
import { runOverlayInFakePage } from "./helpers/fake-overlay-page.mjs";

function _getLayer(host) {
  return host.shadow
    .getDescendants()
    .find((node) => node.className === "vc-layer");
}

describe("the overlay's place above modal dialogs", () => {
  it("draws in the browser's top layer, out of the page's sight", () => {
    const { host } = runOverlayInFakePage(buildOverlayScript("bug"));
    assert.equal(_getLayer(host).matches(":popover-open"), true);
    assert.equal(host.popover, undefined);
    assert.equal(host.shadowMode, "closed");
  });

  ["beforetoggle", "focusin"].forEach((type) => {
    it(`goes back on top after a ${type} event, which an opening dialog sends`, () => {
      const { host, dispatchWindowEvent } = runOverlayInFakePage(
        buildOverlayScript("bug"),
      );
      const layer = _getLayer(host);
      const numTimesRaised = layer.numTimesRaised;
      dispatchWindowEvent(type);
      assert.ok(layer.numTimesRaised > numTimesRaised);
      assert.equal(layer.matches(":popover-open"), true);
    });
  });

  it("still draws in a browser without popovers", () => {
    const { overlay, getNodes } = runOverlayInFakePage(
      buildOverlayScript("bug"),
      { hasPopovers: false },
    );
    overlay.caption("Saved");
    assert.equal(getNodes("caption").length, 1);
  });
});
