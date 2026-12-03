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

/** PDF grid and provenance preset identities under the checked campaign. */
export type GeneralPdfProvenancePreset =
  | "pdf-grid-reconstruction"
  | "provenance-peelback";

function _createProps<Id extends GeneralPdfProvenancePreset>(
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
 * Real preflight and drawing fixtures for `pdf-grid-reconstruction` and
 * `provenance-peelback` integration suites.
 */
export const GeneralPdfProvenanceFixtures = {
  /** Resolves declared text slots for one preset and theme source. */
  slots: (
    preset: GeneralPdfProvenancePreset,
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
  /** Builds a pure Node text-fit report from declared preset slots. */
  report: (
    preset: GeneralPdfProvenancePreset,
    input: unknown,
    source = getChartSource(),
  ): TextFitReport => {
    return getTextFitReportFromContent({
      item: preset,
      revision: 0,
      slots: GeneralPdfProvenanceFixtures.slots(preset, input, source),
    });
  },
  /** Renders one frame of the preset under the supplied theme source. */
  render: (
    preset: GeneralPdfProvenancePreset,
    input: unknown,
    source: VideoThemeSource = getChartSource(),
    frame = 150,
  ): string => {
    const graphic =
      preset === "pdf-grid-reconstruction"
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
