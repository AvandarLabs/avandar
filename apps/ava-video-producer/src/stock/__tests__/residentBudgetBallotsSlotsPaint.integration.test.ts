/** Resident Budget Ballots checked SVG paint parity across faces. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { BallotCheckedLabel } from "../presets/ResidentBudgetBallots/BallotCheckedLabel";
import { getBallotGeometryFromInputAndFrame } from "../presets/ResidentBudgetBallots/getBallotGeometryFromInputAndFrame";
import { GenericTallyTotal } from "../presets/ResidentBudgetBallots/ProjectTally/GenericTallyTotal";
import { TallyTotal } from "../presets/ResidentBudgetBallots/ProjectTally/TallyTotal";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ResidentBudgetBallots/ResidentBudgetBallots.fixtures";
import { getBallotTimelineFromTheme } from "../presets/ResidentBudgetBallots/ResidentBudgetBallotsTextGeometry";
import { StockTextSlotsContext } from "../primitives/StockTextSlotsContext";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";

const { classic, patchDataText, render, renderDirect, report, slots } =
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
  tallyArrangement: "rows" as const,
  projects: [
    { id: "bench", label: "Bench", symbol: "bench" as const },
    { id: "books", label: "Books", symbol: "books" as const },
    { id: "garden", label: "", symbol: "garden" as const },
  ],
  ballots: [
    { id: "b1", projectId: "bench" },
    { id: "b2", projectId: "bench" },
  ],
  showTotals: true,
};

function _paintIsolatedSvg(
  source: VideoThemeSource,
  declared: readonly TextSlot[],
  child: ReturnType<typeof createElement>,
): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(
        StockTextSlotsContext.Provider,
        { value: declared },
        createElement("svg", null, child),
      ),
    }),
  );
}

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
    assert.ok(Math.abs(liveOffset - pose.displayOffset) < 1e-4);
    assert.ok(Math.abs(livePaper.x - pose.papers[0].x) < 1e-4);
    assert.ok(Math.abs(livePaper.y - pose.papers[0].y) < 1e-4);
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

test("resident-budget-ballots admits Classic, hides disabled totals, and throws on isolated invalid components", () => {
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
  const isolatedLabelFail = {
    ...CLEAN_TOTALS_INPUT,
    closingNote: "Unsupported 界",
  };
  assert.doesNotThrow(() => {
    return render(PRESET, isolatedLabelFail, classic(), 150);
  });
  assert.throws(() => {
    return renderDirect(PRESET, isolatedLabelFail, source, 150);
  }, /closingNote/);
  const isolatedTotalFail = {
    ...CLEAN_TOTALS_INPUT,
    tallyArrangement: "stacks" as const,
    projects: [
      { id: "bench", label: "Bench", symbol: "bench" as const },
      { id: "books", label: "", symbol: "books" as const },
    ],
  };
  assert.throws(() => {
    return renderDirect(PRESET, isolatedTotalFail, source, 150);
  }, /projects\.1\.total/);
  assert.doesNotThrow(() => {
    return render(PRESET, DEFAULT_INPUT, classic(), 150);
  });
});

test("resident-budget-ballots rejects live text drift on BallotCheckedLabel and TallyTotal", () => {
  const source = patchDataText({ font: "figtreeStudio", weight: 400 });
  const declared = slots(PRESET, CLEAN_TOTALS_INPUT, source);
  const totalSlot = declared.find(propEq("slotId", "projects.0.total"));
  if (!totalSlot || totalSlot.policy !== "single-line") {
    throw new Error("Expected single-line tally total slot");
  }
  const measured = getStockTextLayoutFromSlot(totalSlot);
  if (!measured.ok || measured.value.profile !== "generic") {
    throw new Error("Expected generic tally total layout");
  }
  const driftedChildren = [
    createElement(BallotCheckedLabel, {
      slotId: "closingNote",
      text: "Drifted closing note",
    }),
    createElement(TallyTotal, {
      slotId: "projects.0.total",
      total: 99,
      x: 148,
      y: 200,
      isAbstention: false,
    }),
    createElement(GenericTallyTotal, {
      slot: totalSlot,
      text: "99",
      x: 148,
      y: 200,
      fill: "#ffffff",
      style: measured.value.style,
      run: measured.value.layout.lines[0]?.run,
    }),
  ];
  driftedChildren.forEach((child) => {
    assert.throws(() => {
      return _paintIsolatedSvg(source, declared, child);
    }, /invalid-input slotContext/);
  });
});
