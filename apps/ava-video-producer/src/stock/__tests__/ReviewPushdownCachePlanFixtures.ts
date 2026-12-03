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

type ReviewPushdownCachePlanPreset =
  | "pdf-nearest-label-review"
  | "predicate-pushdown-boundary"
  | "query-column-cache-growth"
  | "schema-plan-local-execution";

function _createProps<Id extends ReviewPushdownCachePlanPreset>(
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
 * `pdf-nearest-label-review`, `predicate-pushdown-boundary`,
 * `query-column-cache-growth`, and `schema-plan-local-execution` integration
 * suites.
 */
export const ReviewPushdownCachePlanFixtures = {
  /**
   * Returns a curated theme source with `label` and `smallCaption` patched
   * alongside the standard graphic roles so raw-text presets run completely on
   * the selected face.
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
                      label: {
                        family: "$atomic.fontFamily.selected",
                        lineHeight,
                      },
                      smallCaption: {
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
    preset: ReviewPushdownCachePlanPreset,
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
    preset: ReviewPushdownCachePlanPreset,
    input: unknown,
    source = getChartSource(),
  ): TextFitReport => {
    return getTextFitReportFromContent({
      item: preset,
      revision: 0,
      slots: ReviewPushdownCachePlanFixtures.slots(preset, input, source),
    });
  },
  /** Renders one checked SVG frame of the preset under the given theme. */
  render: (
    preset: ReviewPushdownCachePlanPreset,
    input: unknown,
    source: VideoThemeSource = getChartSource(),
    frame = 150,
  ): string => {
    const graphic =
      preset === "pdf-nearest-label-review"
        ? createElement(
            StockGraphic,
            _createProps(preset, input, source, frame),
          )
        : preset === "predicate-pushdown-boundary"
          ? createElement(
              StockGraphic,
              _createProps(preset, input, source, frame),
            )
          : preset === "query-column-cache-growth"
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
