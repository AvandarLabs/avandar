import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { StockGraphic } from "../StockGraphic/StockGraphic";
import { getRenderedTextFitReport } from "../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { getChartSource } from "./chartSlots.fixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

const preset = "invalid-table-quarantine";
const input = {
  ...stockContracts[preset].defaultInput,
  originalRows: ["A", "B"],
  attempt: { rowIndex: 0, replacement: "A", outcome: "completed" as const },
  reload: { performed: true, rows: ["A", "B"] },
  labels: { readable: "A", invalid: "A", blocked: "A", reload: "AǺ" },
  showAttempt: false,
};
function _getSource({
  font = "inter",
  emphasis = 12,
  scale = 3,
  letterSpacing,
}: Readonly<{
  font?: string;
  emphasis?: number;
  scale?: number;
  letterSpacing?: number;
}> = {}) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                stroke: { emphasis, scale },
                text: {
                  graphic: {
                    data: {
                      weight: "400",
                      ...(letterSpacing === undefined ? {} : { letterSpacing }),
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
}

function _drawQuarantine({
  requestInput,
  source,
  frame,
}: Readonly<{
  requestInput: Readonly<typeof input>;
  source: VideoThemeSource;
  frame: number;
}>): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(StockGraphic, {
        preset,
        input: requestInput,
        frame,
        schemaVersion: 1,
      }),
    }),
  );
}

test("quarantine admits and paints the reload caption beside the completed tick", () => {
  const source = _getSource();
  const theme = makeResolvedVideoThemeFromSource(source);
  assert.equal(theme.semantic.sketch.shape.roughness, 0);
  assert.equal(theme.semantic.sketch.box.roughness, 0);
  const report = getRenderedTextFitReport({
    request: { preset, input, schemaVersion: 1 },
    outerSource: source,
  });
  assert.equal(report.ok, true);
  const markup = _drawQuarantine({ requestInput: input, source, frame: 150 });
  assert.match(markup, /data-reload-outcome="complete"/u);
  assert.match(markup, /aria-label="AǺ"/u);
});

test("quarantine accepts safe copy beside a thick or ordinary completed tick", () => {
  const safe = { ...input, labels: { ...input.labels, reload: "A" } };
  const cases = [
    [safe, _getSource()],
    [input, _getSource({ font: "inter", emphasis: 1, scale: 1 })],
    [input, _getSource({ font: "arial" })],
  ] as const;
  cases.forEach(([requestInput, source]) => {
    assert.equal(
      getRenderedTextFitReport({
        request: { preset, input: requestInput, schemaVersion: 1 },
        outerSource: source,
      }).ok,
      true,
    );
    assert.match(
      _drawQuarantine({ requestInput, source, frame: 150 }),
      /data-reload-outcome="complete"/u,
    );
  });
});

test("quarantine rejects literal text that exceeds the painted row", () => {
  const overflowing = { ...input, originalRows: ["A", "W".repeat(18)] };
  const source = _getSource({
    font: "inter",
    emphasis: 12,
    scale: 3,
    letterSpacing: 2,
  });
  const report = getRenderedTextFitReport({
    request: { preset, input: overflowing, schemaVersion: 1 },
    outerSource: source,
    frames: [0],
  });
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "originalRows.1" && issue.reason === "word-overflow"
      );
    }),
  );
  assert.throws(() => {
    return _drawQuarantine({ requestInput: overflowing, source, frame: 0 });
  }, /originalRows\.1: word-overflow/u);
});

test("quarantine refuses reload copy that exceeds its own four-line budget", () => {
  const source = _getSource({
    font: "inter",
    emphasis: 1,
    scale: 1,
    letterSpacing: 1,
  });
  const overflowing = {
    ...input,
    labels: { ...input.labels, reload: "W".repeat(34) },
  };
  const report = getRenderedTextFitReport({
    request: { preset, input: overflowing },
    outerSource: source,
    frames: [150],
  });
  assert.equal(report.ok, false);
  assert.partialDeepStrictEqual(report.issues, [
    {
      slotId: "labels.reload",
      fieldPath: ["labels", "reload"],
      reason: "line-overflow",
    },
  ]);
  assert.throws(() => {
    return _drawQuarantine({ requestInput: overflowing, source, frame: 150 });
  }, /labels\.reload: line-overflow/u);
});
