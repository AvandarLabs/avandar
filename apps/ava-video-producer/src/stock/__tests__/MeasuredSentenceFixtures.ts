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

/** Measured sentence preset identities under the checked text-slot campaign. */
export type MeasuredSentencePreset =
  | "prose-measurement-ledger"
  | "utterance-to-model-draft";

function _createProps<Id extends MeasuredSentencePreset>(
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
 * `prose-measurement-ledger` and `utterance-to-model-draft` integration suites.
 */
export const MeasuredSentenceFixtures = {
  /** Returns declared text slots for one measured-sentence preset and theme. */
  slots: (
    preset: MeasuredSentencePreset,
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
    preset: MeasuredSentencePreset,
    input: unknown,
    source = getChartSource(),
  ): TextFitReport => {
    return getTextFitReportFromContent({
      item: preset,
      revision: 0,
      slots: MeasuredSentenceFixtures.slots(preset, input, source),
    });
  },
  /** Renders one checked SVG frame of the preset under the given theme. */
  render: (
    preset: MeasuredSentencePreset,
    input: unknown,
    source: VideoThemeSource = getChartSource(),
    frame = 150,
  ): string => {
    const graphic =
      preset === "prose-measurement-ledger"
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
