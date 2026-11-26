/** Resident Budget Ballots checked SVG paint parity across faces. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getBallotGeometryFromInputAndFrame } from "../presets/ResidentBudgetBallots/getBallotGeometryFromInputAndFrame";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ResidentBudgetBallots/ResidentBudgetBallots.fixtures";
import { getBallotTimelineFromTheme } from "../presets/ResidentBudgetBallots/ResidentBudgetBallotsTextGeometry";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const { patchDataText, render, report, slots } =
  ConsentReturnBallotShelfFixtures;
const PRESET = "resident-budget-ballots";

const PRIMARY_INSTANCES = ["figtreeStudio", "inter", "jetbrainsMono"].flatMap(
  (font) => {
    return [400, 500, 600, 700].map((weight) => {
      return { font, weight };
    });
  },
);

const CLEAN_TOTALS_INPUT = {
  ...fixtures[1].input,
  projects: [
    { id: "bench", label: "Bench", symbol: "bench" as const },
    { id: "books", label: "Books", symbol: "books" as const },
    { id: "garden", label: "", symbol: "garden" as const },
  ],
  ballots: [
    { id: "b1", projectId: "bench" },
    { id: "b2", projectId: null },
  ],
  showTotals: true,
};

test("resident-budget-ballots keeps painted text identical to preflight across primary faces", () => {
  PRIMARY_INSTANCES.forEach(({ font, weight }) => {
    const source = patchDataText({ font, weight });
    const checked = report(PRESET, CLEAN_TOTALS_INPUT, source);
    assert.equal(checked.ok, true, `${font}@${weight} must pass`);
    const markup = render(PRESET, CLEAN_TOTALS_INPUT, source, 150);
    slots(PRESET, CLEAN_TOTALS_INPUT, source).forEach((slot) => {
      const measured = getStockTextLayoutFromSlot(slot);
      assert.equal(measured.ok, true, slot.slotId);
      assertGeospatialSlotPaint(measured.value, markup);
    });
  });
});

test("resident-budget-ballots matches live moving tally offset and paper geometry", () => {
  const source = patchDataText({ font: "figtreeStudio", weight: 400 });
  const resolved = makeResolvedVideoThemeFromSource(source);
  const timeline = getBallotTimelineFromTheme(CLEAN_TOTALS_INPUT, resolved);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  [92, 150].forEach((frame) => {
    const pose = timeline[frame];
    const liveOffset =
      256 * (1 - motion.ramp(frame, 84, motion.scale(24), motion.exit.easing));
    const livePaper = getBallotGeometryFromInputAndFrame({
      input: CLEAN_TOTALS_INPUT,
      frame,
      index: 0,
      motion,
    });
    assert.ok(Math.abs(liveOffset - pose.displayOffset) < 1e-5);
    assert.ok(Math.abs(livePaper.x - pose.papers[0].x) < 1e-5);
    assert.ok(Math.abs(livePaper.y - pose.papers[0].y) < 1e-5);
    const markup = render(PRESET, CLEAN_TOTALS_INPUT, source, frame);
    const declared = slots(PRESET, CLEAN_TOTALS_INPUT, source);
    ["projects.0.label", "projects.0.total"].forEach((slotId) => {
      const slot = declared.find((candidate) => {
        return candidate.slotId === slotId;
      });
      assert.ok(slot);
      const measured = getStockTextLayoutFromSlot(slot);
      assert.equal(measured.ok, true);
      assertGeospatialSlotPaint(measured.value, markup, {
        x: slot.x,
        y: slot.y + liveOffset,
      });
    });
  });
});

test("resident-budget-ballots exercises Classic, hidden totals toggle, and throwing render", () => {
  const source = patchDataText({ font: "figtreeStudio", weight: 400 });
  const hiddenMarkup = render(
    PRESET,
    { ...CLEAN_TOTALS_INPUT, showTotals: false },
    source,
    150,
  );
  assert.equal(
    hiddenMarkup.includes('data-text-slot="projects.0.total"'),
    false,
  );
  const failingTotalInput = {
    ...CLEAN_TOTALS_INPUT,
    projects: CLEAN_TOTALS_INPUT.projects.slice(0, 2),
  };
  assert.throws(() => {
    return render(PRESET, failingTotalInput, source, 150);
  });
  const unsupported = { ...DEFAULT_INPUT, closingNote: "Unsupported 界" };
  assert.doesNotThrow(() => {
    return render(PRESET, unsupported, DEFAULT_VIDEO_THEME_SOURCE, 150);
  });
  assert.throws(() => {
    return render(PRESET, unsupported, source, 150);
  });
});
