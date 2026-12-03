/** Shared Reading Circles face, clearance, stroke, and shelf bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { SocialSectorLearningFixtures as fixtures } from "./SocialSectorLearningFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/SharedReadingCircles/SharedReadingCircles.schema";

const preset = "shared-reading-circles";

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

function _getBounds(
  input: Input,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

function _patchStrokeScale(scale: number): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { selected: scale } },
          semantic: { stroke: { scale: "$atomic.multiplier.selected" } },
        },
      },
    },
  });
}

test("shared reading circles admits JetBrains Mono and rejects Inter on obstacle-free book-to-page clearance", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    books: [
      { ...base.books[0], label: `${"W".repeat(8)} ${"W".repeat(8)} WWWg` },
      ...base.books.slice(1),
    ],
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.15,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.15,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "readingGroups.0.bookLabel", "height-overflow") &&
      _hasIssue(interReport, "readingGroups.0.pageLabel", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /readingGroups\.0\.(bookLabel|pageLabel)/);
});

function _makeTallBookInput(firstPageLabel: string): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    books: base.books.map((book, index) => {
      return index === 0
        ? {
            ...book,
            label: `${"W".repeat(8)} ${"W".repeat(8)} WWWg`,
            pageLabel: firstPageLabel,
          }
        : { ...book, pageLabel: "   " };
    }),
  };
}

test("shared reading circles enforces obstacle-free vertical text clearance between book label and page label", () => {
  const base = stockContracts[preset].defaultInput;
  const themeSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.15,
  });
  const whitespaceInput = _makeTallBookInput("   ");
  const collidingInput = _makeTallBookInput(base.books[0].pageLabel);
  const passReport = fixtures.report(preset, whitespaceInput, themeSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, whitespaceInput, themeSource, 150);
  });
  const failReport = fixtures.report(preset, collidingInput, themeSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "readingGroups.0.bookLabel", "height-overflow") &&
      _hasIssue(failReport, "readingGroups.0.pageLabel", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.ok(
    _getBounds(collidingInput, themeSource, "readingGroups.0.bookLabel")
      .height <
      _getBounds(whitespaceInput, themeSource, "readingGroups.0.bookLabel")
        .height,
  );
  assert.throws(() => {
    return fixtures.render(preset, collidingInput, themeSource, 150);
  }, /readingGroups\.0\.(bookLabel|pageLabel)/);
});

test("shared reading circles clamps extreme-theme post-clearance bounds without invalid-input issues", () => {
  const input = stockContracts[preset].defaultInput;
  const extremeSource = fixtures.extremeTheme();
  const slots = fixtures.slots(preset, input, extremeSource);
  assert.ok(
    slots.every((slot) => {
      return (
        slot.availableBounds === undefined ||
        (slot.availableBounds.width >= 0.01 &&
          slot.availableBounds.height >= 0.01)
      );
    }),
  );
  const report = fixtures.report(preset, input, extremeSource);
  assert.equal(
    report.issues.some(propEq("reason", "invalid-input")),
    false,
    JSON.stringify(report.issues),
  );
});

test("shared reading circles tightens group count and reader badge bounds under scaled strokes", () => {
  const input = stockContracts[preset].defaultInput;
  const baseSource = _patchStrokeScale(1);
  const heavySource = _patchStrokeScale(3);
  const countBase = _getBounds(input, baseSource, "readingGroups.0.groupCount");
  const countHeavy = _getBounds(
    input,
    heavySource,
    "readingGroups.0.groupCount",
  );
  assert.ok(
    countHeavy.y > countBase.y,
    `expected scaled table ellipse stroke to raise groupCount top: ${countHeavy.y} vs ${countBase.y}`,
  );
  const badgeBase = _getBounds(input, baseSource, "learners.0.badge");
  const badgeHeavy = _getBounds(input, heavySource, "learners.0.badge");
  assert.ok(
    badgeHeavy.x > badgeBase.x,
    `expected scaled person glyph stroke to push badge left edge right: ${badgeHeavy.x} vs ${badgeBase.x}`,
  );
});

test("shared reading circles admits side-shelf four-reader group when showGroupCounts is enabled", () => {
  const sideCountsInput: Input = {
    ...stockContracts[preset].fixtures[3].input,
    showGroupCounts: true,
  };
  const report = fixtures.report(
    preset,
    sideCountsInput,
    fixtures.theme("figtreeStudio"),
  );
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  [24, 96, 118, 150].forEach((frame) => {
    assert.doesNotThrow(() => {
      return fixtures.render(
        preset,
        sideCountsInput,
        fixtures.theme("figtreeStudio"),
        frame,
      );
    });
  });
});

test("shared reading circles rejects two-book side-shelf collision on readingGroups.0.bookLabel", () => {
  const twoBookSideInput: Input = {
    ...stockContracts[preset].defaultInput,
    startingShelf: "side",
  };
  const source = fixtures.theme("figtreeStudio");
  const report = fixtures.report(preset, twoBookSideInput, source);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "readingGroups.0.bookLabel", "height-overflow"),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, twoBookSideInput, source, 0);
  }, /readingGroups\.0\.bookLabel/);
});

test("shared reading circles rejects roster label colliding with carrier PersonGlyph head at frame 44", () => {
  const base = stockContracts[preset].defaultInput;
  const collidingRosterInput: Input = {
    ...base,
    learners: base.learners.map((learner, index) => {
      return index === 4 ? { ...learner, label: "WWWWWW WWWWWWWW" } : learner;
    }),
  };
  const source = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.3,
  });
  const report = fixtures.report(preset, collidingRosterInput, source);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "learners.4.label", "height-overflow"),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, collidingRosterInput, source, 44);
  }, /learners\.4\.label/);
});
