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

type NormalizationFocusLeaseSplicePreset =
  | "cell-normalization"
  | "chart-focus-edit"
  | "expiring-lease"
  | "pipeline-step-splice";

function _createProps<Id extends NormalizationFocusLeaseSplicePreset>(
  preset: Id,
  input: unknown,
  source: VideoThemeSource,
  frame: number,
): {
  preset: Id;
  input: ReturnType<typeof parseStockInput<Id>>;
  frame: number;
} {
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

/**
 * Pure Node preflight and checked SSR render harness for
 * `cell-normalization`, `chart-focus-edit`, `expiring-lease`, and
 * `pipeline-step-splice` integration suites.
 */
export const NormalizationFocusLeaseSpliceFixtures = {
  /**
   * Returns a curated theme source with `value` patched alongside the standard
   * graphic roles so raw-text presets run completely on the selected face.
   */
  theme: (font = "figtreeStudio", lineHeight = 1.5): VideoThemeSource => {
    return getScopedVideoThemeSource({
      outer: getChartSource(font, lineHeight),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  text: {
                    graphic: {
                      value: {
                        family: "$atomic.fontFamily.selected",
                        lineHeight,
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
  /** Returns declared text slots for one preset and theme source. */
  slots: (
    preset: NormalizationFocusLeaseSplicePreset,
    input: unknown,
    source = getChartSource(),
  ): TextSlot[] => {
    const contract = stockContracts[preset];
    const capability =
      "textLayout" in contract ? contract.textLayout : undefined;
    assert.ok(capability, `${preset} must declare every painted label`);
    return [
      ...capability.getSlots({
        input,
        theme: makeResolvedVideoThemeFromSource(source),
        canvas: { width: 960, height: 600 },
      }),
    ];
  },
  /** Runs pure Node text-fit preflight over every declared slot. */
  report: (
    preset: NormalizationFocusLeaseSplicePreset,
    input: unknown,
    source = getChartSource(),
  ): TextFitReport => {
    return getTextFitReportFromContent({
      item: preset,
      revision: 0,
      slots: NormalizationFocusLeaseSpliceFixtures.slots(preset, input, source),
    });
  },
  /** Renders one checked SVG frame of the preset under the given theme. */
  render: (
    preset: NormalizationFocusLeaseSplicePreset,
    input: unknown,
    source: VideoThemeSource = getChartSource(),
    frame = 150,
  ): string => {
    const graphic =
      preset === "cell-normalization"
        ? createElement(
            StockGraphic,
            _createProps(preset, input, source, frame),
          )
        : preset === "chart-focus-edit"
          ? createElement(
              StockGraphic,
              _createProps(preset, input, source, frame),
            )
          : preset === "expiring-lease"
            ? createElement(
                StockGraphic,
                _createProps(preset, input, source, frame),
              )
            : createElement(
                StockGraphic,
                _createProps(preset, input, source, frame),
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
