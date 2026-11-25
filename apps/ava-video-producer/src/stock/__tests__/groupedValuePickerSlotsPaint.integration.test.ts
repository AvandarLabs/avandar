/** Grouped Value Picker painted spans, 12 faces, legacy role, glyphs. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getPickerCopyFromFrame } from "../presets/GroupedValuePicker/getPickerCopyFromFrame";
import { getPickerGroupsFromInput } from "../presets/GroupedValuePicker/getPickerGroupsFromInput";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { PickerZipperDrilldownFixtures as fixtures } from "./PickerZipperDrilldownFixtures";

const preset = "grouped-value-picker";

function _getNumericModeInput() {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    observations: [
      { id: "a", value: 2 },
      { id: "b", value: 4 },
      { id: "c", value: 4 },
    ],
  };
}

test("grouped value picker checked paint matches Node preflight across initial, traveling, attaching, and settled frames", () => {
  const input = _getNumericModeInput();
  const groups = getPickerGroupsFromInput(input);
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const source = getChartSource(font);
    const motion = makeVideoMotionFromTokens(
      makeResolvedVideoThemeFromSource(source).semantic.motion,
    );
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);

    const travelMarkup = fixtures.render(preset, input, source, 76);
    input.observations.forEach((_observation, index) => {
      const copy = getPickerCopyFromFrame({
        input,
        index,
        frame: 76,
        groups,
        motion,
      });
      assert.ok(copy);
      assertGeospatialSlotPaint(
        report.layouts[`calculation.copies.${index}`],
        travelMarkup,
        { x: copy.x, y: copy.y },
      );
    });

    const settledMarkup = fixtures.render(preset, input, source, 150);
    Object.keys(report.layouts).forEach((slotId) => {
      assertGeospatialSlotPaint(report.layouts[slotId], settledMarkup);
    });
  });

  const defaultInput = stockContracts[preset].defaultInput;
  const interSource = getChartSource("inter");
  const interReport = fixtures.report(preset, defaultInput, interSource);
  assert.equal(interReport.ok, true, JSON.stringify(interReport.issues));
  const interSettled = fixtures.render(preset, defaultInput, interSource, 150);
  Object.keys(interReport.layouts).forEach((slotId) => {
    assertGeospatialSlotPaint(interReport.layouts[slotId], interSettled);
  });
});

test("grouped value picker preserves measured spans and literal underlines across all twelve primary face instances", () => {
  const base = _getNumericModeInput();
  const input = {
    ...base,
    observations: [
      { id: "a\nb", value: 2 },
      { id: "  ", value: 4 },
      { id: "c1", value: 4 },
    ],
  };
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    (["400", "500", "600", "700"] as const).forEach((weight) => {
      const source = getScopedVideoThemeSource({
        outer: getChartSource(font, 1.5),
        inner: {
          patches: [
            {
              other: {
                video: {
                  semantic: {
                    text: {
                      graphic: {
                        data: {
                          weight,
                          letterSpacing: 0.04,
                          transform: "uppercase",
                          numeric: "tabular-nums",
                        },
                      },
                    },
                  },
                },
              },
            },
          ],
        },
      });
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      const idLayout = report.layouts["observations.0.id.0"];
      assert.ok(idLayout.profile === "generic");
      assert.equal(idLayout.style.font.fontId, font);
      assert.equal(idLayout.style.font.weight, Number(weight));
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(idLayout, markup);
      assertGeospatialSlotPaint(report.layouts["observations.1.id.0"], markup);
      assert.match(markup, /data-literal-underline=""/);
    });
  });
});

test("grouped value picker retains large valid Classic data role while generic rejects overflowing literal observation ids", () => {
  const input = {
    ..._getNumericModeInput(),
    observations: [
      { id: "WWWWWW", value: 2 },
      { id: "b", value: 4 },
    ],
    labels: {
      entity: "Site",
      field: "Field",
      unit: "u",
      countUnit: "c",
      missing: "M",
      result: "R",
    },
  };
  const largeRole = (font: string) => {
    return getScopedVideoThemeSource({
      outer: getChartSource(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  text: {
                    graphic: {
                      data: { size: 48, weight: "700", letterSpacing: 0.4 },
                    },
                  },
                },
              },
            },
          },
        ],
      },
    });
  };
  assert.equal(fixtures.report(preset, input, largeRole("arial")).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, largeRole("arial"), 150);
  });
  const genericReport = fixtures.report(preset, input, largeRole("inter"));
  assert.equal(genericReport.ok, false);
  assert.ok(
    genericReport.issues.some((issue) => {
      return issue.slotId === "observations.0.id.0";
    }),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, largeRole("inter"), 150);
  }, /observations\.0\.id\.0/);
});

test("grouped value picker rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = _getNumericModeInput();
  const unsupported = {
    ...base,
    observations: [{ id: "界-1", value: 2 }, ...base.observations.slice(1)],
  };
  const source = getChartSource("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "observations.0.id.0" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /observations\.0\.id\.0/);
});
