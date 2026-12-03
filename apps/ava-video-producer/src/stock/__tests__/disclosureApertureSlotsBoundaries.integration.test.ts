/** Disclosure Aperture face, corner, clearance, and copy-occlusion bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { CustodyDashboardApertureDetourFixtures as fixtures } from "./CustodyDashboardApertureDetourFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/DisclosureAperture/DisclosureAperture.schema";

const preset = "disclosure-aperture";

function _createAllRetainInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    fields: base.fields.map((field) => {
      return { ...field, disclosure: "retain" as const };
    }),
  };
}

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
  input: Readonly<Input>,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

function _patchCornerScale(scale: number): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: {
            multiplier: { selected: scale },
            strokeWidth: { text: 6 },
          },
          semantic: {
            corner: { scale: "$atomic.multiplier.selected" },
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

test("disclosure aperture admits JetBrains Mono and rejects Inter on the same field value face boundary", () => {
  const base = _createAllRetainInput();
  const boundaryInput: Input = {
    ...base,
    fields: [
      { ...base.fields[0], value: "W".repeat(28) },
      ...base.fields.slice(1),
    ],
  };
  const monoSource = fixtures.theme("jetbrainsMono");
  const interSource = fixtures.theme("inter");
  const passReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const failReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "fields.0.value", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /fields\.0\.value/);
});

test("disclosure aperture enforces vertical clearance between field label and value", () => {
  const base = _createAllRetainInput();
  const tallLabelInput: Input = {
    ...base,
    fields: [
      { ...base.fields[0], label: "W".repeat(22) },
      ...base.fields.slice(1),
    ],
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.3,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.3,
  });
  const passReport = fixtures.report(preset, tallLabelInput, compactSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, tallLabelInput, compactSource, 150);
  });
  const failReport = fixtures.report(preset, tallLabelInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "fields.0.label", "height-overflow") &&
      _hasIssue(failReport, "fields.0.value", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, tallLabelInput, tallSource, 150);
  }, /fields\.0\.label|fields\.0\.value/);
});

test("disclosure aperture intersects inner field and outer document rounded corners and clears policy marks", () => {
  const withMarks = _createAllRetainInput();
  const withoutMarks: Input = { ...withMarks, showPolicyMarks: false };
  const sharpSource = _patchCornerScale(0);
  const roundedSource = _patchCornerScale(3);

  assert.equal(fixtures.report(preset, withMarks, sharpSource).ok, true);
  assert.equal(fixtures.report(preset, withoutMarks, roundedSource).ok, true);

  const sharpBounds = _getBounds(withoutMarks, sharpSource, "fields.0.label");
  const roundedBounds = _getBounds(
    withoutMarks,
    roundedSource,
    "fields.0.label",
  );
  assert.ok(
    roundedBounds.x > sharpBounds.x &&
      roundedBounds.x + roundedBounds.width < sharpBounds.x + sharpBounds.width,
    JSON.stringify({ sharpBounds, roundedBounds }),
  );

  const markedBounds = _getBounds(withMarks, sharpSource, "fields.0.label");
  assert.ok(
    markedBounds.x > sharpBounds.x && Math.abs(markedBounds.x - 87) < 1e-6,
    `expected retain diamond right edge 87, got ${markedBounds.x}`,
  );
});

test("disclosure aperture detects opaque outbound copy occlusion over its source row while passing retain control", () => {
  const source = fixtures.theme("figtreeStudio");
  const retainInput = _createAllRetainInput();
  const sharedInput = stockContracts[preset].defaultInput;

  const passReport = fixtures.report(preset, retainInput, source);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, retainInput, source, 48);
  });

  const failReport = fixtures.report(preset, sharedInput, source);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "fields.0.label", "word-overflow") &&
      _hasIssue(failReport, "fields.0.value", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, sharedInput, source, 48);
  }, /fields\.0/);
});
