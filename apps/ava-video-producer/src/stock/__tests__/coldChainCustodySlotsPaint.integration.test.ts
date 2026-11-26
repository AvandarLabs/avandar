/** Cold Chain Custody checked SVG paint and container-timeline parity. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getColdChainTimelineFromTheme } from "../presets/ColdChainCustody/ColdChainCustodyTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { ChosenClassroomClusterColdChainFixtures as fixtures } from "./ChosenClassroomClusterColdChainFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/ColdChainCustody/ColdChainCustody.schema";

const preset = "cold-chain-custody";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertTimelineMatchesMotion(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getColdChainTimelineFromTheme(input, theme)[frame];
  input.crates.forEach((_crate, index) => {
    const first = motion.ramp(
      frame,
      36 + index * motion.scaleStagger(2),
      motion.scale(30),
      motion.travel.easing,
    );
    const second = motion.ramp(
      frame,
      72 + index * motion.scaleStagger(2),
      motion.scale(35),
      motion.travel.easing,
    );
    const expectedX = 280 + 230 * first + 230 * second;
    assert.ok(
      Math.abs(expectedX - pose.containerXs[index]) < 1e-3,
      `crate ${index}@${frame}`,
    );
  });
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

function _patchOversizedTotalValue(): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      fontSizes: { xs: "36px" },
      other: {
        video: {
          semantic: {
            text: {
              graphic: {
                value: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.xs",
                  weight: "$atomic.fontWeight.bold",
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

test("cold chain custody timeline matches makeVideoMotionFromTokens and painted SVG matches preflight", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[1].input,
    stockContracts[preset].fixtures[3].input,
    stockContracts[preset].fixtures[4].input,
  ].forEach((input) => {
    assert.equal(fixtures.report(preset, input, source).ok, true);
    [32, 52, 72, 92, 116, 150].forEach((frame) => {
      _assertTimelineMatchesMotion(input, source, frame);
    });
    [32, 82, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });

  const hiddenMarkup = fixtures.render(
    preset,
    stockContracts[preset].fixtures[4].input,
    source,
    150,
  );
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="crates\.0\.id"/);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="totals\.total"/);
});

test("cold chain custody admits and paints all twelve primary face and weight instances", () => {
  const input = stockContracts[preset].defaultInput;
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("cold chain custody rejects missing glyphs under curated faces while keeping built-in Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    sceneLabel: "Fictional custody 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.deepEqual(
      report.issues.map((issue) => {
        return `${issue.slotId}:${issue.reason}`;
      }),
      ["sceneLabel:unsupported-sequence"],
    );
    assert.throws(() => {
      return fixtures.render(preset, missingGlyphInput, source, 150);
    });
  });

  const classic = fixtures.classic();
  assert.equal(fixtures.report(preset, missingGlyphInput, classic).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyphInput, classic, 150);
  });
});

test("ColdChainCheckedRawText and SceneLabel throw directly when isolated", () => {
  const base = stockContracts[preset].defaultInput;
  const figtree = fixtures.theme("figtreeStudio");
  const labelFailInput: Input = {
    ...base,
    copy: { ...base.copy, arrival: "Arrival 界" },
  };
  assert.deepEqual(
    fixtures.report(preset, labelFailInput, figtree).issues.map((issue) => {
      return issue.slotId;
    }),
    ["copy.arrival"],
  );
  assert.throws(() => {
    return fixtures.renderDirect(preset, labelFailInput, figtree, 150);
  }, /copy\.arrival/);

  const rawFailSource = _patchOversizedTotalValue();
  const rawFailIds: ReadonlySet<string> = new Set(
    fixtures.report(preset, base, rawFailSource).issues.map((issue) => {
      return issue.slotId;
    }),
  );
  assert.ok(rawFailIds.has("totals.total"), JSON.stringify([...rawFailIds]));
  assert.throws(() => {
    return fixtures.renderDirect(preset, base, rawFailSource, 150);
  }, /totals\.total/);
});
