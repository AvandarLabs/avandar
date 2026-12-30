import assert from "node:assert/strict";
import test from "node:test";
import { ReplacementFonts } from "./ReplacementFonts";

test("tight text is offered the curated proportional fonts", () => {
  assert.deepEqual(ReplacementFonts.compact, ["figtreeStudio", "inter"]);
});

test("a missing character is offered every curated font", () => {
  assert.deepEqual(ReplacementFonts.broadCoverage, [
    "figtreeStudio",
    "inter",
    "jetbrainsMono",
  ]);
});

test("an unmeasured font is offered measured fonts, curated ones first", () => {
  assert.deepEqual(ReplacementFonts.measured, [
    "figtreeStudio",
    "inter",
    "arial",
  ]);
});

test("an unmeasured mono font is offered mono fonts, then a compact one", () => {
  assert.deepEqual(ReplacementFonts.measuredMono, [
    "courier",
    "jetbrainsMono",
    "figtreeStudio",
  ]);
});
