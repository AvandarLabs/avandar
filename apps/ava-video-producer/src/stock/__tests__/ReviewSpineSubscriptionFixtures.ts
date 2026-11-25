import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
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

/** Review, spine, and subscription presets under checked text-slot checks. */
export type ReviewSpineSubscriptionPreset =
  | "duplicate-review-stack"
  | "entity-spine-assembly"
  | "filter-subscription-scope";

function _createProps<Id extends ReviewSpineSubscriptionPreset>(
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

/**
 * Pure Node preflight and checked SSR render harness for
 * `duplicate-review-stack`, `entity-spine-assembly`, and
 * `filter-subscription-scope` integration suites.
 */
export const ReviewSpineSubscriptionFixtures = {
  /** Returns declared text slots for one preset and theme source. */
  slots: (
    preset: ReviewSpineSubscriptionPreset,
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
  /** Runs pure Node text-fit preflight over every declared slot. */
  report: (
    preset: ReviewSpineSubscriptionPreset,
    input: unknown,
    source = getChartSource(),
  ): TextFitReport => {
    return getTextFitReportFromContent({
      item: preset,
      revision: 0,
      slots: ReviewSpineSubscriptionFixtures.slots(preset, input, source),
    });
  },
  /** Renders one checked SVG frame of the preset under the given theme. */
  render: (
    preset: ReviewSpineSubscriptionPreset,
    input: unknown,
    source: VideoThemeSource = getChartSource(),
    frame = 150,
  ): string => {
    const graphic =
      preset === "duplicate-review-stack"
        ? createElement(
            StockGraphic,
            _createProps(preset, input, source, frame),
          )
        : preset === "entity-spine-assembly"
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
