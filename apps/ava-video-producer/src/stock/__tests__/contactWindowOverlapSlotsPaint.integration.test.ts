/** Contact Window Overlap SVG paint parity and timeline agreement. */

import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { fixtures } from "../presets/ContactWindowOverlap/ContactWindowOverlap.fixtures";
import { getContactTimelineFromTheme } from "../presets/ContactWindowOverlap/ContactWindowOverlapTextGeometry";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/ContactWindowOverlap/ContactWindowOverlap.schema";

const PRESET = "contact-window-overlap";
const CHANGED_INPUT: Input = fixtures[3].input;
const TOGGLES_INPUT: Input = fixtures[4].input;
const PRIMARY_INSTANCES = ["figtreeStudio", "inter", "jetbrainsMono"].flatMap(
  (font) => {
    return [400, 500, 600, 700].map((weight) => {
      return { font, weight };
    });
  },
);

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = harness.render(PRESET, input, source, frame);
  harness.slots(PRESET, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

function _patchOversizedLedgerBody(): VideoThemeSource {
  return harness.patchTheme({
    patch: {
      fontSizes: { "2xl": "120px" },
      other: {
        video: {
          semantic: {
            text: {
              graphic: {
                body: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.2xl",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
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

test("contact-window-overlap paints identical spans to preflight across all 12 curated instances", () => {
  PRIMARY_INSTANCES.forEach(({ font, weight }) => {
    const source = harness.patchDataText({ font, weight });
    const checked = harness.report(PRESET, CHANGED_INPUT, source);
    assert.equal(checked.ok, true, `${font}@${weight}`);
    _assertPaintedFrame(CHANGED_INPUT, source, 150);
  });
});

test("contact-window-overlap pure timeline agrees with makeVideoMotionFromTokens and live paint", () => {
  const source = harness.patchDataText({ font: "figtreeStudio", weight: 400 });
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const timeline = getContactTimelineFromTheme(CHANGED_INPUT, resolved);
  [0, 20, 48, 72, 110, 150].forEach((frame) => {
    const pure = timeline[frame];
    const liveStencilY = Motion.mix({
      t: motion.ramp(frame, 36, motion.scale(60), motion.travel.easing),
      from: 85,
      to: 195,
    });
    assert.ok(Math.abs(liveStencilY - pure.stencilY) < 1e-3, `y@${frame}`);
    assert.equal(pure.stencilVisible, motion.reveal(frame, 36) > 0);
    assert.equal(
      pure.ledgerVisible,
      motion.ramp(frame, 116, motion.scale(10)) > 0,
    );
    _assertPaintedFrame(CHANGED_INPUT, source, frame);
  });
  const hiddenMarkup = harness.render(PRESET, TOGGLES_INPUT, source, 150);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="ledger\.\d+\.count"/);
});

test("contact-window-overlap rejects unsupported glyphs on curated faces while Classic admits them", () => {
  const unsupported: Input = {
    ...CHANGED_INPUT,
    sceneLabel: "Example 界",
  };
  const classic = harness.classic();
  assert.equal(harness.report(PRESET, unsupported, classic).ok, true);
  assert.doesNotThrow(() => {
    return harness.render(PRESET, unsupported, classic, 150);
  });
  const source = harness.theme("figtreeStudio");
  const checked = harness.report(PRESET, unsupported, source);
  assert.equal(checked.ok, false);
  assert.deepEqual(
    checked.issues.map((issue) => {
      return `${issue.slotId}:${issue.reason}`;
    }),
    ["sceneLabel:unsupported-sequence"],
  );
  assert.throws(() => {
    return harness.render(PRESET, unsupported, source, 150);
  }, /sceneLabel/);
});

test("OverlapCheckedRawText and SceneLabel throw directly when isolated", () => {
  const source = harness.theme("figtreeStudio");
  const qualifierFail: Input = {
    ...CHANGED_INPUT,
    copy: { ...CHANGED_INPUT.copy, qualifier: "Qualifier 界" },
  };
  assert.deepEqual(
    harness.report(PRESET, qualifierFail, source).issues.map((issue) => {
      return issue.slotId;
    }),
    ["copy.qualifier"],
  );
  assert.throws(() => {
    return harness.renderDirect(PRESET, qualifierFail, source, 150);
  }, /copy\.qualifier/);

  const rawFailSource = _patchOversizedLedgerBody();
  assert.deepEqual(
    harness.report(PRESET, CHANGED_INPUT, rawFailSource).issues.map((issue) => {
      return issue.slotId;
    }),
    ["ledger.2.count"],
  );
  assert.throws(() => {
    return harness.renderDirect(PRESET, CHANGED_INPUT, rawFailSource, 150);
  }, /ledger\.2\.count/);
});
