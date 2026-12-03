/** Vaccination Session Balance checked SVG paint and timeline parity. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { SceneLabel } from "../presets/VaccinationSessionBalance/SceneLabel";
import { SessionTotalValue } from "../presets/VaccinationSessionBalance/SessionTotalValue";
import { getSessionTimelineFromTheme } from "../presets/VaccinationSessionBalance/VaccinationSessionBalanceTextGeometry";
import { StockTextSlotsContext } from "../primitives/StockTextSlotsContext";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/VaccinationSessionBalance/VaccinationSessionBalance.schema";

const preset = "vaccination-session-balance";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertLiveFrameParity(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const pose = getSessionTimelineFromTheme(input, resolved)[frame];
  const lidT = motion.ramp(frame, 16, motion.scale(20), motion.entrance.easing);
  const liveLidX = Motion.mix({ t: lidT, from: 245, to: 200 });
  const liveLidY = Motion.mix({ t: lidT, from: 195, to: 155 });
  assert.ok(Math.abs(liveLidX - pose.lidX) < 1e-3);
  assert.ok(Math.abs(liveLidY - pose.lidY) < 1e-3);
  assert.equal(motion.reveal(frame, 112) > 0, pose.totalsVisible);
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

function _getIssueSlotIds(
  input: Readonly<Input>,
  source: VideoThemeSource,
): string[] {
  return fixtures.report(preset, input, source).issues.map(prop("slotId"));
}

function _mountSlotMarkup(
  source: VideoThemeSource,
  slots: readonly TextSlot[],
  element: ReturnType<typeof createElement>,
): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(
        StockTextSlotsContext.Provider,
        { value: slots },
        createElement("svg", null, element),
      ),
    }),
  );
}

test("vaccination session painted SVG spans match preflight with totals shown and hidden", () => {
  const source = fixtures.theme("figtreeStudio");
  const defaultInput = stockContracts[preset].defaultInput;
  const hiddenTotalsInput = stockContracts[preset].fixtures[4].input;
  [defaultInput, hiddenTotalsInput].forEach((input) => {
    assert.equal(fixtures.report(preset, input, source).ok, true);
    [24, 80, 150].forEach((frame) => {
      _assertLiveFrameParity(input, source, frame);
    });
  });
  const hiddenMarkup = fixtures.render(preset, hiddenTotalsInput, source, 150);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="totals\.equation"/);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="totals\.people"/);
});

test("vaccination session admits and paints all twelve primary face and weight instances", () => {
  const input = stockContracts[preset].defaultInput;
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      _assertLiveFrameParity(input, source, 80);
      _assertLiveFrameParity(input, source, 150);
    });
  });
});

test("vaccination session admits Classic and throws on isolated SceneLabel and SessionTotalValue paint", () => {
  const base = stockContracts[preset].defaultInput;
  const classic = fixtures.classic();
  assert.equal(fixtures.report(preset, base, classic).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, base, classic, 150);
  });
  const missingRecipient: Input = {
    ...base,
    recipients: base.recipients.map((recipient, index) => {
      return index === 0 ? { ...recipient, label: "Person 界" } : recipient;
    }),
  };
  assert.deepEqual(_getIssueSlotIds(missingRecipient, fixtures.theme()), [
    "recipients.0.label",
  ]);
  assert.throws(() => {
    return fixtures.renderDirect(
      preset,
      missingRecipient,
      fixtures.theme(),
      150,
    );
  }, /recipients\.0\.label/);
  const oversizedTotal = fixtures.patchTheme({
    patch: { fontSizes: { "28": "120px" } },
  });
  const blankCopyInput: Input = {
    ...base,
    copy: { ...base.copy, unit: " ", people: " " },
  };
  const totalIssueIds = new Set(
    _getIssueSlotIds(blankCopyInput, oversizedTotal),
  );
  assert.equal(totalIssueIds.has("sceneLabel"), false);
  assert.equal(totalIssueIds.has("copy.unit"), false);
  assert.equal(totalIssueIds.has("totals.equation"), true);
  assert.throws(() => {
    return fixtures.renderDirect(preset, blankCopyInput, oversizedTotal, 150);
  }, /totals\.equation/);
});

test("vaccination session throws invalid-input slotContext on SceneLabel and SessionTotalValue mismatch", () => {
  const base = stockContracts[preset].defaultInput;
  const source = fixtures.theme("figtreeStudio");
  const slots = fixtures.slots(preset, base, source);
  assert.throws(() => {
    return _mountSlotMarkup(
      source,
      slots,
      createElement(SceneLabel, {
        slotId: "sceneLabel",
        text: "Wrong heading",
      }),
    );
  }, /invalid-input slotContext/);
  assert.throws(() => {
    return _mountSlotMarkup(
      source,
      slots,
      createElement(SessionTotalValue, {
        slotId: "totals.equation",
        text: "99 = 0 + 0 + 0",
      }),
    );
  }, /invalid-input slotContext/);
  const missingGlyphInput: Input = {
    ...base,
    sceneLabel: "Session balance 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const faceSource = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, faceSource);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "sceneLabel" &&
          issue.reason === "unsupported-sequence"
        );
      }),
    );
    assert.throws(() => {
      return fixtures.render(preset, missingGlyphInput, faceSource, 150);
    });
  });
});
