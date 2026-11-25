/** Shared Jig Preparation face, person-glyph, and vertical clearance bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PanelJigTableWeaveFixtures as fixtures } from "./PanelJigTableWeaveFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/SharedJigPreparation/SharedJigPreparation.schema";

const preset = "shared-jig-preparation";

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

function _patchStrokeScaleWithLineHeight(
  scale: number,
  lineHeight: number,
): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight,
    patch: {
      lineHeights: { selected: String(lineHeight) },
      other: {
        video: {
          atomic: {
            multiplier: { selected: scale },
            strokeWidth: { text: 10 },
          },
          semantic: {
            stroke: { scale: "$atomic.multiplier.selected" },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
                  stroke: "$atomic.strokeWidth.text",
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

test("shared jig preparation admits JetBrains Mono and rejects Inter on the same collaborator face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    collaborators: [
      { id: "a", label: "WWWWWW WWWWWW WWWW", workpieceLabel: "Panel A" },
      { id: "b", label: "Bo", workpieceLabel: "Panel B" },
    ],
  };
  const monoSource = fixtures.theme("jetbrainsMono");
  const interSource = fixtures.theme("inter");
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 90);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "collaborators.0.label", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 90);
  }, /collaborators\.0\.label/);
});

test("shared jig preparation enforces obstacle-free vertical clearance between guide label and collaborator heading", () => {
  const base = stockContracts[preset].defaultInput;
  const stackedInput: Input = {
    ...base,
    guide: {
      ...base.guide,
      label: "WWWWWWWW WWWWWWWW WWWWWW",
    },
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.25,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.3,
    weight: 700,
    letterSpacing: 0.25,
  });
  const passReport = fixtures.report(preset, stackedInput, compactSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  const failReport = fixtures.report(preset, stackedInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "guide.label", "height-overflow") &&
      _hasIssue(failReport, "collaborators.0.label", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tallSource, 90);
  }, /guide\.label|collaborators\.0\.label/);
});

test("shared jig preparation enforces vertical clearance between workpiece caption and moving maker label", () => {
  const base = stockContracts[preset].defaultInput;
  const stackedInput: Input = {
    ...base,
    collaborators: [
      { id: "a", label: "Ari", workpieceLabel: "WWWWWWWW WWWWWWWW WWWWWW" },
      { id: "b", label: "Bo", workpieceLabel: "Panel B" },
    ],
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.35,
    weight: 700,
  });
  assert.equal(fixtures.report(preset, stackedInput, compactSource).ok, true);
  const failReport = fixtures.report(preset, stackedInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(
      failReport,
      "collaborators.0.workpieceLabel",
      "height-overflow",
    ) && _hasIssue(failReport, "makerLabel", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tallSource, 90);
  }, /workpieceLabel|makerLabel/);
});

function _createTightPersonInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    collaborators: [
      {
        id: "a",
        label: "WWWWWW WWWWWW WWWg",
        workpieceLabel: "Workpiece Panel A",
      },
      base.collaborators[1],
    ],
  };
}

test("shared jig preparation tightens collaborator and workpiece bounds against scaled person glyph strokes", () => {
  const input = _createTightPersonInput();
  const baseSource = _patchStrokeScaleWithLineHeight(1, 2.4);
  const heavySource = _patchStrokeScaleWithLineHeight(3, 2.4);
  const passReport = fixtures.report(preset, input, baseSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, baseSource, 90);
  });
  const baseStation = _getBounds(input, baseSource, "collaborators.0.label");
  const heavyStation = _getBounds(input, heavySource, "collaborators.0.label");
  assert.ok(
    heavyStation.y + heavyStation.height < baseStation.y + baseStation.height,
  );
  const basePiece = _getBounds(
    input,
    baseSource,
    "collaborators.0.workpieceLabel",
  );
  const heavyPiece = _getBounds(
    input,
    heavySource,
    "collaborators.0.workpieceLabel",
  );
  assert.ok(heavyPiece.y > basePiece.y);
  const failReport = fixtures.report(preset, input, heavySource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "collaborators.0.label", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, heavySource, 90);
  }, /collaborators\.0\.label/);
});
