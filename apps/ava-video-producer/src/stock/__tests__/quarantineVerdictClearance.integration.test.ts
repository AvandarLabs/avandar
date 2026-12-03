import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { InvalidTableQuarantine } from "../presets/InvalidTableQuarantine/InvalidTableQuarantine";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralLiteralFixtures as fixtures } from "./GeneralLiteralFixtures";

const preset = "invalid-table-quarantine";
const input = {
  ...stockContracts[preset].defaultInput,
  originalRows: ["A", "B"],
  attempt: { rowIndex: 0, replacement: "A", outcome: "completed" as const },
  reload: { performed: true, rows: ["A", "B"] },
  labels: { readable: "A", invalid: "A", blocked: "A", reload: "AǺ" },
  showAttempt: false,
};
function _getSource(font = "inter", emphasis = 12, scale = 3) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                stroke: { emphasis, scale },
                text: { graphic: { data: { weight: "400" } } },
              },
            },
          },
        },
      ],
    },
  });
}

test("quarantine rejects the Inter acute that intersects the completed tick miter", () => {
  const source = _getSource();
  const theme = makeResolvedVideoThemeFromSource(source);
  assert.equal(theme.semantic.sketch.shape.roughness, 0);
  assert.equal(theme.semantic.sketch.box.roughness, 0);
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [["labels.reload", "height-overflow"]],
  );
  assert.throws(() => {
    return parseStockInput({ preset, rawInput: input, theme });
  }, /labels.reload/);
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source,
        element: "none",
        children: createElement(InvalidTableQuarantine, {
          id: "tick-miter",
          input,
          frame: 150,
          accent: "red",
        }),
      }),
    );
  }, /labels.reload/);
});

test("quarantine keeps safe copy beside the thick tick and admits the acute at ordinary stroke", () => {
  const safe = { ...input, labels: { ...input.labels, reload: "A" } };
  assert.equal(fixtures.report(preset, safe, _getSource()).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, safe, _getSource(), 150);
  });
  assert.equal(
    fixtures.report(preset, input, _getSource("inter", 1, 1)).ok,
    true,
  );
  assert.equal(fixtures.report(preset, input, _getSource("arial")).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, _getSource("arial"), 150);
  });
});
