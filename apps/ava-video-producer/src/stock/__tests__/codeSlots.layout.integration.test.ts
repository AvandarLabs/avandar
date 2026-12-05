import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getScanLinesFieldSlot } from "../presets/ScanLines/getScanLinesTextSlots";
import { stockContracts } from "../registry/stockContracts";
import { getCodeSource, getCodeReport, renderCode } from "./codeSlots.fixtures";

test("the last scan row uses the panel edge without reserving an unpainted separator", () => {
  const theme = makeResolvedVideoThemeFromSource(getCodeSource());
  const slot = getScanLinesFieldSlot({
    text: "field",
    index: 5,
    theme,
    isLast: true,
  });
  assert.ok(slot.availableBounds);
  assert.equal(
    slot.availableBounds.y + slot.availableBounds.height,
    486 -
      (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2,
  );
});
test("rough generic code geometry fails explicitly while classic remains supported", () => {
  (["scan-lines"] as const).forEach((preset) => {
    const source = getScopedVideoThemeSource({
      outer: getCodeSource(),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  sketch: {
                    box: { roughness: 2, bowing: 2, seed: 1, randomness: 1 },
                  },
                },
              },
            },
          },
        ],
      },
    });
    const report = getCodeReport(
      preset,
      stockContracts[preset].defaultInput,
      source,
    );
    assert.equal(report.ok, false);
    assert.ok(report.issues.some(propEq("reason", "unsupported-geometry")));
    assert.throws(() => {
      return renderCode(preset, stockContracts[preset].defaultInput, source);
    }, /unsupported-geometry/);
  });
});

test("first scan row uses the panel interior without inventing a preceding separator", () => {
  const theme = makeResolvedVideoThemeFromSource(getCodeSource());
  const slot = getScanLinesFieldSlot({
    text: "field",
    index: 0,
    theme,
    isLast: false,
  });
  assert.equal(
    slot.availableBounds?.y,
    142 +
      (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2,
  );
});

test("middle scan rows clear the painted lower edge of their preceding separator", () => {
  const theme = makeResolvedVideoThemeFromSource(getCodeSource());
  const slot = getScanLinesFieldSlot({
    text: "field",
    index: 1,
    theme,
    isLast: false,
  });
  assert.equal(
    slot.availableBounds?.y,
    207 + (theme.semantic.stroke.hairline * theme.semantic.stroke.scale) / 2,
  );
});
