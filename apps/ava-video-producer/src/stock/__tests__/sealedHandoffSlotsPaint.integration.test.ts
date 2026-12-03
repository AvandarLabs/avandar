/** Sealed Handoff checked SVG paint parity across brief, address, and copy. */
import assert from "node:assert/strict";
import test from "node:test";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SealedFoundationUncertaintyWorkFixtures as fixtures } from "./SealedFoundationUncertaintyWorkFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/SealedHandoff/SealedHandoff.schema";

const preset = "sealed-handoff";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _getStateText(input: Readonly<Input>, frame: number): string {
  if (frame < 66) {
    return input.copy.contents;
  }
  if (frame < 108) {
    return input.copy.covered;
  }
  return input.revealRule === "recipient" && frame >= 120
    ? input.copy.opened
    : input.copy.received;
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
  briefBaseY: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  const showAddress =
    frame >= 66 && (input.revealRule !== "recipient" || frame <= 120);
  fixtures.slots(preset, input, source).forEach((slot) => {
    if (slot.slotId.startsWith("address.") && !showAddress) {
      assert.doesNotMatch(
        markup,
        new RegExp(`data-text-slot="${slot.slotId.replaceAll(".", "\\.")}"`),
      );
      return;
    }
    const activeSlot =
      slot.slotId === "copy.contents"
        ? { ...slot, text: _getStateText(input, frame) }
        : slot;
    const measured = getStockTextLayoutFromSlot(activeSlot);
    assert.equal(measured.ok, true, slot.slotId);
    const pose = slot.slotId.startsWith("brief.")
      ? {
          x: slot.x,
          y: briefBaseY + 24 + Number(slot.slotId.split(".")[1]) * 48,
        }
      : undefined;
    assertGeospatialSlotPaint(measured.value, markup, pose);
  });
}

test("sealed handoff painted SVG spans match preflight across open, transit, and settled frames", () => {
  const source = fixtures.theme("figtreeStudio");
  const defaultInput = stockContracts[preset].defaultInput;
  assert.equal(fixtures.report(preset, defaultInput, source).ok, true);
  _assertPaintedFrame(defaultInput, source, 18, -54);
  _assertPaintedFrame(defaultInput, source, 90, 16);
  _assertPaintedFrame(defaultInput, source, 150, 16);

  const sealedInput = stockContracts[preset].fixtures[3].input;
  assert.equal(fixtures.report(preset, sealedInput, source).ok, true);
  _assertPaintedFrame(sealedInput, source, 150, 16);

  const hiddenMarkup = fixtures.render(
    preset,
    { ...defaultInput, showLabels: false },
    source,
    90,
  );
  assert.doesNotMatch(hiddenMarkup, /data-text-slot=/);
});

test("sealed handoff admits and paints all twelve primary face and weight instances", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const fittingInput: Input = {
    ...defaultInput,
    copy: { ...defaultInput.copy, example: "Fictional metaphor" },
  };
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      const report = fixtures.report(preset, fittingInput, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      _assertPaintedFrame(fittingInput, source, 90, 16);
    });
  });
});

test("sealed handoff rejects missing glyphs only in mounted copy states while keeping Classic admission", () => {
  const base = stockContracts[preset].defaultInput;
  const openedGlyphInput: Input = {
    ...base,
    copy: { ...base.copy, opened: "Opened 界" },
  };
  const unmountedOpenedInput: Input = {
    ...openedGlyphInput,
    revealRule: "remain-sealed",
  };
  const figtree = fixtures.theme("figtreeStudio");
  const recipientReport = fixtures.report(preset, openedGlyphInput, figtree);
  assert.equal(recipientReport.ok, false);
  assert.ok(
    recipientReport.issues.some((issue) => {
      return (
        issue.slotId === "copy.contents" &&
        issue.reason === "unsupported-sequence"
      );
    }),
    JSON.stringify(recipientReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, openedGlyphInput, figtree, 150);
  });
  assert.equal(fixtures.report(preset, unmountedOpenedInput, figtree).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, unmountedOpenedInput, figtree, 150);
  });

  const classic = fixtures.theme("arial");
  assert.equal(fixtures.report(preset, openedGlyphInput, classic).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, openedGlyphInput, classic, 150);
  });
});
