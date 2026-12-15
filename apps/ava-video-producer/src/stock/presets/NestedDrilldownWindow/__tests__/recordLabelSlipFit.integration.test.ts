import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getStockRequestTextFitReport } from "../../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { drawStock } from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { fixtures } from "../NestedDrilldownWindow.fixtures";
import type { Input } from "../NestedDrilldownWindow.schema";

const PRESET = "nested-drilldown-window";
const STUDIO_THEME_IDS = ["figtree-studio", "inter-studio"] as const;
/** Frames 40 to 120 cover both selections opening and the slips receding. */
const SELECTION_FRAMES = Array.from({ length: 41 }, (_unused, index) => {
  return 40 + index * 2;
});
const SETTLED_FRAME = 150;
/** A frame late in the recede, while receding slips are still drawn. */
const RECEDING_FRAME = 110;
const DRAWN_CASES = [
  ...["classic", ...STUDIO_THEME_IDS].flatMap((themeId) => {
    return ["default", "changed", "all-detail"].map((exampleId) => {
      return { themeId, exampleId };
    });
  }),
  { themeId: "classic", exampleId: "dense" },
];

function _getSnapshot(themeId: string) {
  return VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
  });
}

function _getInput(exampleId: string): Input {
  const example = fixtures.find(({ id }) => {
    return id === exampleId;
  });
  assert.ok(example, exampleId);
  return example.input;
}

/** Each drawn slip, paired with the first text painted after it. */
function _drawSlipsAndLabels(input: Input, themeId: string, frame: number) {
  const source = VideoThemeSnapshots.toSource({
    snapshot: _getSnapshot(themeId),
    overrideIds: [PRESET],
  });
  const request = { preset: PRESET, schemaVersion: 1, input } as const;
  const { texts, rects } = getDrawnStockPaintFromMarkup(
    drawStock(request, source, frame),
  );
  return rects
    .filter((rect) => {
      return "data-record-id" in rect.attributes;
    })
    .map((slip) => {
      const label = texts
        .filter((text) => {
          return text.paintIndex > slip.paintIndex;
        })
        .sort((left, right) => {
          return left.paintIndex - right.paintIndex;
        })[0];
      return { id: slip.attributes["data-record-id"], slip, label };
    });
}

/** The drawn height of one record's slip at the late receding frame. */
function _getRecedingSlipHeight(
  exampleId: string,
  themeId: string,
  recordId: string,
): number {
  const drawn = _drawSlipsAndLabels(
    _getInput(exampleId),
    themeId,
    RECEDING_FRAME,
  ).find(({ id }) => {
    return id === recordId;
  });
  assert.ok(drawn, `${exampleId} ${themeId} ${recordId}`);
  return drawn.slip.bottom - drawn.slip.top;
}

DRAWN_CASES.forEach(({ themeId, exampleId }) => {
  test(`${exampleId} under ${themeId} draws every record label inside its own slip`, () => {
    const input = _getInput(exampleId);
    const assertedPairs = [...SELECTION_FRAMES, SETTLED_FRAME].flatMap(
      (frame) => {
        return _drawSlipsAndLabels(input, themeId, frame).filter(
          ({ id, slip, label }) => {
            const record = input.records.find((item) => {
              return item.id === id;
            });
            if (!label || label.label !== record?.label) {
              return false;
            }
            const where = `frame ${frame} record ${id}: label y ${label.top}..${label.bottom}, slip y ${slip.top}..${slip.bottom}`;
            assert.ok(
              label.left >= slip.left && label.right <= slip.right,
              where,
            );
            assert.ok(
              label.top >= slip.top && label.bottom <= slip.bottom,
              where,
            );
            return true;
          },
        );
      },
    );
    assert.ok(assertedPairs.length > 0, "no slip has its record label");
  });
});

test("a receding Classic slip stops at its label while a Studio slip keeps shrinking", () => {
  const classicOneLine = _getRecedingSlipHeight("default", "classic", "b");
  const classicTwoLines = _getRecedingSlipHeight(
    "dense",
    "classic",
    "record 3",
  );
  assert.ok(Math.abs(classicOneLine - 21.7) < 1e-9, String(classicOneLine));
  assert.ok(Math.abs(classicTwoLines - 39.9) < 1e-9, String(classicTwoLines));
  STUDIO_THEME_IDS.forEach((themeId) => {
    assert.ok(_getRecedingSlipHeight("default", themeId, "b") < 20.1, themeId);
  });
});

STUDIO_THEME_IDS.forEach((themeId) => {
  test(`dense under ${themeId} stays refused at the stacked record labels`, () => {
    const report = getStockRequestTextFitReport({
      request: { preset: PRESET, schemaVersion: 1, input: _getInput("dense") },
      theme: _getSnapshot(themeId),
      item: PRESET,
      overrideIds: [PRESET],
    });
    assert.equal(report.ok, false);
    assert.deepEqual(
      [
        ...new Set(
          report.issues.map(({ slotId }) => {
            return slotId;
          }),
        ),
      ].sort(),
      ["records.0.label", "records.3.label"],
    );
  });
});
