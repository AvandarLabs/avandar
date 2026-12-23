import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildOverlayScript } from "../lib/overlay-script.mjs";
import { createFakeElement } from "./helpers/fake-element.mjs";
import { runOverlayInFakePage } from "./helpers/fake-overlay-page.mjs";

function _getLayer(host) {
  return host.shadow
    .getDescendants()
    .find((node) => node.className === "vc-layer");
}

/** Creates an app component's open shadow root. */
function _createAppRoot() {
  return createFakeElement({ tagName: "x-app" }).attachShadow({ mode: "open" });
}

/** Checks that running `openDialog` puts the overlay on top again. */
function _assertRaises({ page, openDialog }) {
  const layer = _getLayer(page.getHost());
  const { numTimesRaised } = layer;
  openDialog();
  assert.ok(layer.numTimesRaised > numTimesRaised);
  assert.equal(layer.matches(":popover-open"), true);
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
      const page = runOverlayInFakePage(buildOverlayScript("bug"));
      _assertRaises({
        page,
        openDialog: () => page.dispatchWindowEvent({ type }),
      });
    });
  });

  it("goes above a dialog in a shadow root the focus is already in", () => {
    const page = runOverlayInFakePage(buildOverlayScript("bug"));
    const appRoot = _createAppRoot();
    page.dispatchWindowEvent({ type: "focusin", path: [appRoot] });
    ["beforetoggle", "focusin"].forEach((type) => {
      _assertRaises({
        page,
        openDialog: () => page.dispatchRootEvent({ shadowRoot: appRoot, type }),
      });
    });
  });

  it("goes above a dialog in a shadow root inside another", () => {
    const page = runOverlayInFakePage(buildOverlayScript("bug"));
    const appRoot = _createAppRoot();
    const childRoot = _createAppRoot();
    page.dispatchWindowEvent({ type: "focusin", path: [appRoot] });
    page.dispatchRootEvent({
      shadowRoot: appRoot,
      type: "focusin",
      path: [childRoot, appRoot],
    });
    _assertRaises({
      page,
      openDialog: () =>
        page.dispatchRootEvent({ shadowRoot: childRoot, type: "beforetoggle" }),
    });
  });

  it("goes above a dialog after the page's document is written again", () => {
    const page = runOverlayInFakePage(buildOverlayScript("bug"));
    page.reopenDocument();
    page.overlay.caption("Saved");
    _assertRaises({
      page,
      openDialog: () => page.dispatchWindowEvent({ type: "beforetoggle" }),
    });
  });

  it("goes above a dialog while the page's clock is paused", () => {
    const page = runOverlayInFakePage(buildOverlayScript("bug"));
    page.pauseClock();
    _assertRaises({
      page,
      openDialog: () => page.dispatchWindowEvent({ type: "beforetoggle" }),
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
