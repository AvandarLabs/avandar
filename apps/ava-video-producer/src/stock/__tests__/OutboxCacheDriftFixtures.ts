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

/** Outbox, cache, and drift presets under the checked text-slot campaign. */
export type OutboxCacheDriftPreset =
  | "atomic-outbox-commit"
  | "cache-reuse"
  | "document-region-drift-check";

function _createProps<Id extends OutboxCacheDriftPreset>(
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
 * `atomic-outbox-commit`, `cache-reuse`, and `document-region-drift-check`
 * integration suites.
 */
export const OutboxCacheDriftFixtures = {
  /** Returns declared text slots for one preset and theme source. */
  slots: (
    preset: OutboxCacheDriftPreset,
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
    preset: OutboxCacheDriftPreset,
    input: unknown,
    source = getChartSource(),
  ): TextFitReport => {
    return getTextFitReportFromContent({
      item: preset,
      revision: 0,
      slots: OutboxCacheDriftFixtures.slots(preset, input, source),
    });
  },
  /** Renders one checked SVG frame of the preset under the given theme. */
  render: (
    preset: OutboxCacheDriftPreset,
    input: unknown,
    source: VideoThemeSource = getChartSource(),
    frame = 150,
  ): string => {
    const graphic =
      preset === "atomic-outbox-commit"
        ? createElement(
            StockGraphic,
            _createProps(preset, input, source, frame),
          )
        : preset === "cache-reuse"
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
