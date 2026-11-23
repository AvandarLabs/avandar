import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { stockContracts } from "../registry/stockContracts";
import { StockGraphic } from "../StockGraphic/StockGraphic";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

/** Complete chart-family inventories, tested against every shipped fixture. */
export const CHART_PRESETS = [
  "bar-race",
  "line-trace",
  "metric-counter",
] as const;
/** Curated fixtures declare the admitted line height for every actual role. */
export function getChartSource(
  font = "figtreeStudio",
  lineHeight = 1.5,
): VideoThemeSource {
  return VideoThemeSnapshots.toSource({
    snapshot: {
      themeId: "chart-test",
      patches: [],
      documents: [
        {
          schemaVersion: 1,
          id: "chart-test",
          label: "Chart test",
          extends: "classic",
          other: {
            video: {
              atomic: { fontFamily: { selected: font } },
              semantic: {
                text: {
                  graphic: Object.fromEntries(
                    [
                      "eyebrow",
                      "pill",
                      "footnote",
                      "lineNumber",
                      "code",
                      "field",
                      "meta",
                      "title",
                      "body",
                      "figure",
                      "choice",
                      "data",
                      "detail",
                      "note",
                      "secondary",
                    ].map((role) => {
                      return [
                        role,
                        { family: "$atomic.fontFamily.selected", lineHeight },
                      ];
                    }),
                  ),
                },
              },
            },
          },
        },
      ],
    },
    overrideIds: [],
  });
}
/** Pure report over the checked registered producer. */
export function getChartReport(
  preset: (typeof CHART_PRESETS)[number],
  input: unknown,
  source = getChartSource(),
): TextFitReport {
  const capability = stockContracts[preset].textLayout;
  assert.ok(capability, `${preset} declares its complete painted text`);
  return getTextFitReportFromContent({
    item: preset,
    revision: 0,
    slots: capability.getSlots({
      input,
      theme: makeResolvedVideoThemeFromSource(source),
      canvas: { width: 960, height: 600 },
    }),
  });
}
/** Frame-controlled SVG for comparing preflight and drawing identities. */
export function renderChart(
  preset: (typeof CHART_PRESETS)[number],
  input: unknown,
  source = getChartSource(),
  frame = 150,
): string {
  const theme = makeResolvedVideoThemeFromSource(source);
  const graphic =
    preset === "bar-race"
      ? createElement(StockGraphic, {
          preset,
          input: parseStockInput({ preset, rawInput: input, theme }),
          frame,
        })
      : preset === "line-trace"
        ? createElement(StockGraphic, {
            preset,
            input: parseStockInput({ preset, rawInput: input, theme }),
            frame,
          })
        : createElement(StockGraphic, {
            preset,
            input: parseStockInput({ preset, rawInput: input, theme }),
            frame,
          });
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: graphic,
    }),
  );
}

/** Independent inventory includes conditional legends and captions. */
export function getChartExpectedIds(
  preset: (typeof CHART_PRESETS)[number],
  rawInput: unknown,
): readonly string[] {
  if (preset === "bar-race") {
    const input = parseStockInput({ preset, rawInput });
    return [
      "displayCopy.rankingInMotion",
      "displayCopy.fictionalData",
      "heading",
      ...[0, 25, 50, 75, 100].map((value) => {
        return `ticks.${value}`;
      }),
      ...input.bars.flatMap((_, index) => {
        return [`bars.${index}.label`, `bars.${index}.value`];
      }),
      ...(input.showLegend
        ? input.bars.map((_, index) => {
            return `bars.${index}.legend`;
          })
        : []),
      "displayCopy.illustrativeValuesFixed0100Scale",
      "displayCopy.periodTransition",
      "displayCopy.periodFinal",
    ];
  }
  if (preset === "line-trace") {
    const input = parseStockInput({ preset, rawInput });
    return [
      "displayCopy.lineTrace",
      "displayCopy.fictionalData",
      "heading",
      ...[0, 25, 50, 75, 100].map((value) => {
        return `ticks.${value}`;
      }),
      "period.first",
      "period.last",
      "seriesLabel",
      ...(input.showReference ? ["referenceLabel"] : []),
      "displayCopy.samplePeriods",
    ];
  }
  return [
    "displayCopy.metricCounter",
    "displayCopy.fictionalData",
    "label",
    "value",
    "displayCopy.sampleTotal",
    "displayCopy.aMeasuredArrivalFollowedByAReadingHold",
  ];
}
