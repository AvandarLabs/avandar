/** Equal Count Unequal Volume face, tab corner, and transitive bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PermissionVolumeExpertiseRecognitionFixtures as fixtures } from "./PermissionVolumeExpertiseRecognitionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/EqualCountUnequalVolume/EqualCountUnequalVolume.schema";

const preset = "equal-count-unequal-volume";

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

test("equal count unequal volume admits JetBrains Mono and rejects Inter on the same copy face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    copy: {
      ...base.copy,
      size: "WWWWWWWWWWWWWWWWWWWWWWWW",
    },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 1.5,
    weight: 700,
    letterSpacing: 0.4,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.5,
    weight: 700,
    letterSpacing: 0.4,
  });

  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });

  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "copy.size", "line-overflow") ||
      _hasIssue(interReport, "copy.size", "word-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /copy\.size/);
});

test("equal count unequal volume enforces additive CountTab corner insets and item-to-tab bounds", () => {
  const input = stockContracts[preset].defaultInput;
  const squareSource = fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { zero: 0 } },
          semantic: { corner: { scale: "$atomic.multiplier.zero" } },
        },
      },
    },
  });
  const roundedSource = fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { triple: 3 } },
          semantic: { corner: { scale: "$atomic.multiplier.triple" } },
        },
      },
    },
  });
  const controlReport = fixtures.report(preset, input, squareSource);
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  const squareItem = _getBounds(input, squareSource, "groups.0.items.0.label");
  const roundedItem = _getBounds(
    input,
    roundedSource,
    "groups.0.items.0.label",
  );
  assert.ok(
    roundedItem.x > squareItem.x,
    "scaled CountTab corner radius shrinks item label available x additively",
  );

  const twoLineItem: Input = {
    ...input,
    groups: [
      {
        ...input.groups[0],
        items: [
          { ...input.groups[0].items[0], label: "WWWWWWWW ggggggg" },
          input.groups[0].items[1],
          input.groups[0].items[2],
        ],
      },
      input.groups[1],
    ],
  };
  const tightSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.8,
    weight: 700,
    letterSpacing: 0.4,
  });
  assert.equal(
    fixtures.report(preset, input, tightSource).ok,
    true,
    "single-line item labels clear CountTab interior bounds",
  );
  const tabOverflow = fixtures.report(preset, twoLineItem, tightSource);
  assert.equal(tabOverflow.ok, false);
  assert.ok(
    _hasIssue(tabOverflow, "groups.0.items.0.label", "height-overflow"),
    JSON.stringify(tabOverflow.issues),
  );
});

test("equal count unequal volume enforces transitive header clearance across whitespace basisLabel", () => {
  const base = stockContracts[preset].defaultInput;
  const whitespaceBasis: Input = {
    ...base,
    copy: {
      ...base.copy,
      count: "WWWWWWWWWWWW WWWWWWWWWWW",
    },
    measure: {
      ...base.measure,
      basisLabel: " ",
    },
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  const controlReport = fixtures.report(preset, whitespaceBasis, compactSource);
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  const itemKindBounds = _getBounds(whitespaceBasis, tallSource, "itemKind");
  const group0Bounds = _getBounds(
    whitespaceBasis,
    tallSource,
    "groups.0.label",
  );
  assert.ok(
    itemKindBounds.y + itemKindBounds.height < 135 && group0Bounds.y > 80,
    "transitive clearance binds itemKind and groups.0.label across whitespace basisLabel",
  );
});

test("equal count unequal volume enforces vertical clearance between shelf 0 totalValue and shelf 1 scaleMax", () => {
  const base = stockContracts[preset].defaultInput;
  const byteScaleInput: Input = {
    ...base,
    measure: {
      ...base.measure,
      displayUnit: "B",
      scaleMaximumBytes: 59_876_543,
    },
  };
  const interSource = fixtures.theme("inter");
  const controlReport = fixtures.report(preset, byteScaleInput, interSource);
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));

  const scaleMaxBounds = _getBounds(
    byteScaleInput,
    interSource,
    "groups.1.scaleMax",
  );
  const totalValueBounds = _getBounds(
    byteScaleInput,
    interSource,
    "groups.0.totalValue",
  );
  const group1CountBounds = _getBounds(
    byteScaleInput,
    interSource,
    "groups.1.count",
  );
  assert.ok(
    scaleMaxBounds.y > 313,
    `groups.1.scaleMax.availableBounds.y (${scaleMaxBounds.y}) must clear groups.0.totalValue (y=313) rather than stopping at 295.5`,
  );
  assert.ok(
    totalValueBounds.y + totalValueBounds.height <= 345.125,
    `groups.0.totalValue bottom (${totalValueBounds.y + totalValueBounds.height}) must clear the taller groups.1.scaleMax ascent (345.125)`,
  );
  assert.ok(
    group1CountBounds.y > 135,
    `groups.1.count.availableBounds.y (${group1CountBounds.y}) must clear groups.0.count`,
  );

  const collidingStrokeSource = fixtures.patchTheme({
    font: "inter",
    patch: {
      spacing: { strokeWide: "33px" },
      other: {
        video: {
          semantic: {
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
                  stroke: "$spacing.strokeWide",
                  color: "$color.text",
                },
              },
            },
          },
        },
      },
    },
  });
  const collisionReport = fixtures.report(
    preset,
    byteScaleInput,
    collidingStrokeSource,
  );
  assert.equal(collisionReport.ok, false);
  assert.ok(
    _hasIssue(collisionReport, "groups.1.scaleMax", "height-overflow") &&
      _hasIssue(collisionReport, "groups.0.totalValue", "height-overflow"),
    JSON.stringify(collisionReport.issues),
  );
});
