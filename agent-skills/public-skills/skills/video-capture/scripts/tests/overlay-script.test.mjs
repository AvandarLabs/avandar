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
});
