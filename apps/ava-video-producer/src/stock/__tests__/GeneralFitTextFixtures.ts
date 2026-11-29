import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { stockContracts } from "../registry/stockContracts";
import { StockGraphic } from "../StockGraphic/StockGraphic";
import { getChartSource } from "./chartSlots.fixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  TextFitReport,
  TextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";
/** General fixed-size FitText presets sharing the checked contract campaign. */
export type GeneralFitTextPreset =
  | "tradeoff-pivot"
  | "queue-relief"
  | "paired-contrast"
  | "retry-backoff";
/** Real-theme preflight and drawing fixtures for general preset integration. */
export const GeneralFitTextFixtures = {
  /** Builds explicit motion patches for full-state admission regressions. */
  motionSource: (
    motion: Record<string, unknown>,
    font = "figtreeStudio",
  ): VideoThemeSource => {
    return getScopedVideoThemeSource({
      outer: getChartSource(font),
      inner: {
        patches: [{ other: { video: { semantic: { motion } } } }],
      },
    });
  },
  /** Resolves data styles with a Classic body for role-isolation checks. */
  source: (
    font: string,
    weight = "400",
    letterSpacing = 0.1,
  ): VideoThemeSource => {
    return getScopedVideoThemeSource({
      outer: getChartSource(font, 2),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  text: {
                    graphic: {
                      body: { family: "courier" },
                      data: {
                        weight,
                        letterSpacing,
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
  },
  slots: (
    preset: GeneralFitTextPreset,
    input: unknown,
    source = getChartSource(),
  ): readonly TextSlot[] => {
    const contract = stockContracts[preset];
    const capability =
      "textLayout" in contract ? contract.textLayout : undefined;
    assert.ok(capability, `${preset} must declare every painted label`);
    return capability.getSlots({
      input,
      theme: makeResolvedVideoThemeFromSource(source),
      canvas: { width: 960, height: 600 },
    });
  },
  report: (
    preset: GeneralFitTextPreset,
    input: unknown,
    source = getChartSource(),
  ): TextFitReport => {
    return getTextFitReportFromContent({
      item: preset,
      revision: 0,
      slots: GeneralFitTextFixtures.slots(preset, input, source),
    });
  },
  render: (
    preset: GeneralFitTextPreset,
    input: unknown,
    source: VideoThemeSource = getChartSource(),
    frame = 150,
  ): string => {
    const graphic =
      preset === "tradeoff-pivot"
        ? createElement(
            StockGraphic,
            _createGraphicPropsFromInput(preset, input, source, frame),
          )
        : preset === "queue-relief"
          ? createElement(
              StockGraphic,
              _createGraphicPropsFromInput(preset, input, source, frame),
            )
          : preset === "paired-contrast"
            ? createElement(
                StockGraphic,
                _createGraphicPropsFromInput(preset, input, source, frame),
              )
            : createElement(
                StockGraphic,
                _createGraphicPropsFromInput(preset, input, source, frame),
              );
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source,
        element: "none",
        children: graphic,
      }),
    );
  },
};

function _createGraphicPropsFromInput<Id extends GeneralFitTextPreset>(
  preset: Id,
  input: unknown,
  source: VideoThemeSource,
  frame: number,
) {
  return {
    preset,
    input: parseStockInput({
      preset,
      rawInput: input,
      theme: makeResolvedVideoThemeFromSource(source),
    }),
    frame,
  };
}
