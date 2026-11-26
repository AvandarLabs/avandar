/** Pocket Inference face, rounded-corner, stroke, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_INPUT,
  fixtures as pocketFixtures,
} from "../presets/PocketInference/PocketInference.fixtures";
import { JournalParameterOfflinePocketFixtures } from "./JournalParameterOfflinePocketFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { StockTextRectangle } from "../contracts/stockTextLayout/stockTextLayout.types";

const { patchDataText, patchTheme, report, slots } =
  JournalParameterOfflinePocketFixtures;

function _getBounds(
  input: unknown,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = slots("pocket-inference", input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

function _patchDefaultStroke(
  font: string,
  width: number,
  scale: number,
): VideoThemeSource {
  return patchTheme({
    font,
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { heavy: width },
            multiplier: { selected: scale },
          },
          semantic: {
            stroke: {
              default: "$atomic.strokeWidth.heavy",
              scale: "$atomic.multiplier.selected",
            },
          },
        },
      },
    },
  });
}

function _patchCornerAndStroke(
  font: string,
  cornerScale: number,
  strokeWidth: number,
  strokeScale: number,
): VideoThemeSource {
  return patchTheme({
    font,
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { heavy: strokeWidth },
            multiplier: {
              selectedCorner: cornerScale,
              selectedStroke: strokeScale,
            },
          },
          semantic: {
            corner: { scale: "$atomic.multiplier.selectedCorner" },
            stroke: {
              default: "$atomic.strokeWidth.heavy",
              scale: "$atomic.multiplier.selectedStroke",
            },
          },
        },
      },
    },
  });
}

function _patchExtremeOverflowTheme(): VideoThemeSource {
  return patchTheme({
    font: "inter",
    lineHeight: 5,
    patch: {
      lineHeights: { selected: "5" },
      other: {
        video: {
          atomic: {
            letterSpacing: { selected: 0.4 },
            strokeWidth: { extreme: 12 },
            multiplier: { extreme: 3 },
          },
          semantic: {
            stroke: {
              default: "$atomic.strokeWidth.extreme",
              emphasis: "$atomic.strokeWidth.extreme",
              scale: "$atomic.multiplier.extreme",
            },
            corner: { scale: "$atomic.multiplier.extreme" },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.bold",
                  lineHeight: "$lineHeights.selected",
                  letterSpacing: "$atomic.letterSpacing.selected",
                  stroke: "$atomic.strokeWidth.extreme",
                  color: "$color.text",
                },
              },
            },
          },
        },
      },
    },
  });
}

test("pocket-inference separates faces on the same accent stroke boundary", () => {
  const figtree = report(
    "pocket-inference",
    DEFAULT_INPUT,
    _patchDefaultStroke("figtreeStudio", 12, 1.55),
  );
  const mono = report(
    "pocket-inference",
    DEFAULT_INPUT,
    _patchDefaultStroke("jetbrainsMono", 12, 1.55),
  );
  assert.equal(figtree.ok, true);
  assert.equal(mono.ok, false);
  assert.ok(
    mono.issues.some((issue) => {
      return (
        issue.slotId === "response.label" && issue.reason === "height-overflow"
      );
    }),
  );
});

test("pocket-inference tightens moving cartridge labels against phone rounded corners", () => {
  const source = _patchCornerAndStroke("inter", 3, 12, 1.5);
  const phoneInput = { ...DEFAULT_INPUT, deviceShape: "phone" as const };
  const tabletInput = { ...DEFAULT_INPUT, deviceShape: "tablet" as const };
  const phoneDetail = _getBounds(phoneInput, source, "model.detail");
  const tabletDetail = _getBounds(tabletInput, source, "model.detail");
  assert.ok(
    phoneDetail.x + phoneDetail.width < tabletDetail.x + tabletDetail.width,
    `expected phone right edge < tablet right edge, got ${phoneDetail.x + phoneDetail.width} vs ${tabletDetail.x + tabletDetail.width}`,
  );
  const phoneReport = report("pocket-inference", phoneInput, source);
  const tabletReport = report("pocket-inference", tabletInput, source);
  assert.equal(phoneReport.ok, false);
  assert.ok(
    phoneReport.issues.some((issue) => {
      return issue.slotId === "model.label" && issue.reason === "word-overflow";
    }),
    JSON.stringify(phoneReport.issues),
  );
  assert.equal(tabletReport.ok, true);
});

test("pocket-inference rejects response accent border and casing stroke collisions", () => {
  const heavyAccent = report(
    "pocket-inference",
    DEFAULT_INPUT,
    _patchDefaultStroke("figtreeStudio", 12, 2),
  );
  assert.equal(heavyAccent.ok, false);
  assert.ok(
    heavyAccent.issues.some((issue) => {
      return (
        issue.slotId === "response.label" && issue.reason === "height-overflow"
      );
    }),
  );
  const heavyCasing = report(
    "pocket-inference",
    DEFAULT_INPUT,
    _patchDefaultStroke("inter", 12, 3),
  );
  assert.equal(heavyCasing.ok, false);
  assert.ok(
    heavyCasing.issues.some((issue) => {
      return (
        issue.slotId === "copy.boundary" && issue.reason === "height-overflow"
      );
    }),
  );
});

test("pocket-inference enforces symmetric vertical clearance between response lines", () => {
  const wrappedLine = `${"W".repeat(21)} ${"W".repeat(22)}`;
  const wideSpacing = patchDataText({
    font: "inter",
    lineHeight: 2.2,
    weight: 700,
    letterSpacing: 0.4,
  });
  const singleLine = report(
    "pocket-inference",
    { ...DEFAULT_INPUT, response: { label: "R", lines: [wrappedLine] } },
    wideSpacing,
  );
  const twoLines = report(
    "pocket-inference",
    {
      ...DEFAULT_INPUT,
      response: { label: "R", lines: [wrappedLine, "Second line"] },
    },
    wideSpacing,
  );
  assert.equal(singleLine.ok, true);
  assert.equal(twoLines.ok, false);
  assert.ok(
    twoLines.issues.some((issue) => {
      return (
        issue.slotId === "response.lines.0" &&
        issue.reason === "height-overflow"
      );
    }),
  );
  assert.ok(
    twoLines.issues.some((issue) => {
      return (
        issue.slotId === "response.lines.1" &&
        issue.reason === "height-overflow"
      );
    }),
  );
});

test("pocket-inference clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const dense = pocketFixtures[2].input;
  const extremeSource = _patchExtremeOverflowTheme();
  [DEFAULT_INPUT, dense, { ...dense, deviceShape: "phone" as const }].forEach(
    (input) => {
      const declared = slots("pocket-inference", input, extremeSource);
      assert.ok(
        declared.every((slot) => {
          return (
            slot.availableBounds === undefined ||
            (slot.availableBounds.width >= 0.01 &&
              slot.availableBounds.height >= 0.01)
          );
        }),
      );
      const checked = report("pocket-inference", input, extremeSource);
      assert.equal(checked.ok, false);
      assert.deepEqual(
        checked.issues.filter((issue) => {
          return issue.reason === "invalid-input";
        }),
        [],
      );
    },
  );
});
