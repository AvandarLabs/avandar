import assert from "node:assert/strict";
import { describe, it } from "node:test";
import vm from "node:vm";
import { buildOverlayScript } from "../lib/overlay-script.mjs";
import {
  createFakeElement,
  runOverlayInFakePage,
} from "./helpers/fake-overlay-page.mjs";

describe("buildOverlayScript", () => {
  it("declares the mode and inlines placement without export keywords", () => {
    const script = buildOverlayScript("bug");
    assert.match(script, /const VIDEO_CAPTURE_MODE = "bug";/);
    assert.match(script, /function chooseCaptionPlacement\(/);
    assert.doesNotMatch(script, /^export /m);
  });

  it("rejects an unknown mode", () => {
    assert.throws(() => buildOverlayScript("loud"), /Unknown mode "loud"/);
  });

  it("parses as a classic script", () => {
    assert.doesNotThrow(() => new vm.Script(buildOverlayScript("showcase")));
  });

  it("exits early in child iframes without creating an overlay or window API", () => {
    const script = buildOverlayScript("bug");
    const childWindow = {};
    childWindow.self = childWindow;
    childWindow.top = {};
    const context = vm.createContext({
      window: childWindow,
      document: {
        get readyState() {
          throw new Error("should not access document in child iframe");
        },
      },
    });
    assert.doesNotThrow(() => vm.runInContext(script, context));
    assert.equal(childWindow.__videoCapture, undefined);
  });

  it("draws inside a closed shadow root, so app locators never match it", () => {
    const { host } = runOverlayInFakePage(buildOverlayScript("bug"));
    assert.equal(host.shadowMode, "closed");
  });

  it("boxes the element it is given", () => {
    const { overlay, getNodes } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    const rect = { x: 100, y: 200, width: 300, height: 40 };
    const element = createFakeElement({ tagName: "button", rect });

    assert.deepEqual({ ...overlay.boxElement(element, { id: "box-1" }) }, rect);

    const [frame] = getNodes("box-1");
    assert.equal(frame.style.left, "94px");
    assert.equal(frame.style.top, "194px");
    assert.equal(frame.style.width, "312px");
    assert.equal(frame.style.height, "52px");
  });

  it("zooms into an inert copy that swaps an iframe for a placeholder", () => {
    const { overlay, getNodes } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    const element = createFakeElement({ tagName: "section" });
    element.append(createFakeElement({ tagName: "iframe" }));

    overlay.zoomElement(element, { id: "zoom-1", x: 10, y: 20 });

    const [frame] = getNodes("zoom-1");
    const [copy] = frame.querySelectorAll("section");
    assert.equal(frame.inert, true);
    assert.deepEqual(
      copy.children.map((child) => child.tagName),
      ["DIV"],
    );
    assert.equal(element.children[0].tagName, "IFRAME");
  });

  it("restores the recorder's caption on a new page", () => {
    const { overlay, getNodes } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    overlay.syncState({
      caption: { html: "Saved", step: null, position: "bottom" },
    });
    assert.deepEqual(
      getNodes("caption").map((node) => node.innerHTML),
      ["Saved"],
    );
  });

  it("keeps a caption set on the current page over the recorder's older one", () => {
    const { overlay, getNodes } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    overlay.caption("Newer");
    overlay.syncState({
      caption: { html: "Older", step: null, position: "bottom" },
    });
    assert.deepEqual(
      getNodes("caption").map((node) => node.innerHTML),
      ["Newer"],
    );
  });
});
