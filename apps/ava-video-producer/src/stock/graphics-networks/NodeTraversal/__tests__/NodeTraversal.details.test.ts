import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getStockRequestTextFitReport } from "../../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { drawTraversal } from "./traversalScenes";
import type { StockThemeExtreme } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import type { VideoThemePatch } from "../../../../videoTheme/videoTheme.types";
import type { NodeTraversalInput } from "../../../presets/NodeTraversal/NodeTraversal.schema";

/** The width every node's detail has to itself. */
const DETAIL_WIDTH = 170;
const STUDIO_THEMES = ["figtree-studio", "inter-studio"];
const DETAILS = ["case_id", "supply_kits_delivered", "sum of visits"];
const WALK: NodeTraversalInput = {
  nodes: DETAILS.map((detail, index) => {
    return { x: 150 + index * 300, y: 300, label: "ABC"[index], detail };
  }),
  edges: [
    [0, 1],
    [1, 2],
  ],
  route: [0, 1, 2],
  showRouteLabel: false,
};
/** One frame while the nodes rise into place, and one long after. */
const FRAMES = [18, 150];

function _makeDetailSize(size: number): VideoThemePatch {
  return { fontSizes: { "3xs": `${size}px` } };
}

function _makeDetailSpacing(letterSpacing: number): VideoThemePatch {
  const semantic = { text: { graphic: { detail: { letterSpacing } } } };
  return { other: { video: { semantic } } };
}

const WIDE_TYPE = Object.entries({
  "14 px": [_makeDetailSize(14)],
  "96 px": [_makeDetailSize(96)],
  "letters 0.1em apart": [_makeDetailSpacing(0.1)],
  "letters 0.4em apart": [_makeDetailSpacing(0.4)],
  "letters 0.4em apart at 96 px": [
    _makeDetailSpacing(0.4),
    _makeDetailSize(96),
  ],
});

/** The size and width of each detail one frame paints, in node order. */
function _readDetails({
  extreme,
  frame,
  input = WALK,
}: Readonly<{
  extreme: StockThemeExtreme;
  frame: number;
  input?: NodeTraversalInput;
}>) {
  const { texts } = getDrawnStockPaintFromMarkup(
    drawTraversal({ input, frame, extreme }),
  );
  return input.nodes.map(({ detail }) => {
    const text = texts.find((candidate) => {
      return candidate.text.trim() === detail;
    });
    assert.ok(text, `f${frame}: ${detail} is not whole`);
    return { fontSize: text.fontSize, width: text.right - text.left };
  });
}

STUDIO_THEMES.forEach((themeId) => {
  WIDE_TYPE.forEach(([name, patches]) => {
    const extreme = { name, themeId, patches };

    test(`details too wide for their slot are set smaller, ${themeId} at ${name}`, () => {
      FRAMES.forEach((frame) => {
        const details = _readDetails({ extreme, frame });
        const widest = Math.max(
          ...details.map(({ width }) => {
            return width;
          }),
        );
        assert.ok(widest <= DETAIL_WIDTH, `f${frame}: ${widest} units wide`);
        assert.ok(widest > DETAIL_WIDTH - 1, `f${frame}: only ${widest} wide`);
        // One graph has one size of detail, whichever of them is too wide.
        const sizes = details.map(({ fontSize }) => {
          return fontSize;
        });
        assert.deepEqual(sizes, Array(sizes.length).fill(sizes[0]));
      });
    });

    test(`the fit check admits what is drawn, ${themeId} at ${name}`, () => {
      const report = getStockRequestTextFitReport({
        request: { preset: "node-traversal", input: WALK },
        theme: VideoThemeSnapshots.fromLibrary({
          library: BUILT_IN_VIDEO_THEMES,
          themeId,
          patches,
        }),
      });
      assert.equal(report.ok, true, JSON.stringify(report.issues));
    });
  });

  test(`details that fit keep the size of the theme, ${themeId}`, () => {
    [12, 13].forEach((size) => {
      const patches = [_makeDetailSize(size)];
      const extreme = { name: `${size} px`, themeId, patches };
      _readDetails({ extreme, frame: 150 }).forEach(({ fontSize }) => {
        assert.equal(fontSize, size);
      });
    });
  });
});

test("Classic keeps the size of the theme for every detail it admits", () => {
  [12, 14, 40].forEach((size) => {
    const patches = [_makeDetailSize(size)];
    const extreme = { name: `${size} px`, themeId: "classic", patches };
    _readDetails({ extreme, frame: 150 }).forEach(({ fontSize }) => {
      assert.equal(fontSize, size);
    });
  });
});
