import assert from "node:assert/strict";
import { describe, it } from "node:test";
import vm from "node:vm";
import { buildOverlayScript } from "../lib/overlay-script.mjs";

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

  it("uses a closed shadow root, direct element targeting, inert zooms, and Node-synced state", () => {
    const script = buildOverlayScript("bug");
    assert.match(script, /attachShadow\(\{\s*mode:\s*"closed"\s*\}\)/);
    assert.doesNotMatch(script, /attachShadow\(\{\s*mode:\s*"open"\s*\}\)/);
    assert.doesNotMatch(script, /elementFromPoint/);
    assert.doesNotMatch(script, /sessionStorage/);
    assert.match(script, /frame\.inert\s*=\s*true/);
    assert.match(script, /ACTIVE_EMBED_TAGS/);
    assert.match(script, /_replaceEmbedWithPlaceholder/);
    assert.match(script, /\bboxElement\b/);
    assert.match(script, /\bzoomElement\b/);
    assert.match(script, /\bsyncState\b/);
  });
});
