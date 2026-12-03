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
  TextSlot,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
/** General literal and label preset identities under the checked campaign. */
export type GeneralLiteralPreset =
  | "resumable-byte-transfer"
  | "invalid-table-quarantine"
  | "late-type-evidence"
  | "expectation-overlay-check";
/** Real preflight and drawing fixtures for general literal presets. */
export const GeneralLiteralFixtures = {
  slots: (
    preset: GeneralLiteralPreset,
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
    preset: GeneralLiteralPreset,
    input: unknown,
    source = getChartSource(),
  ): TextFitReport => {
    return getTextFitReportFromContent({
      item: preset,
      revision: 0,
      slots: GeneralLiteralFixtures.slots(preset, input, source),
    });
  },
  render: (
    preset: GeneralLiteralPreset,
    input: unknown,
    source: VideoThemeSource = getChartSource(),
    frame = 150,
  ): string => {
    const graphic =
      preset === "resumable-byte-transfer"
        ? createElement(
            StockGraphic,
            _createProps(preset, input, source, frame),
          )
        : preset === "invalid-table-quarantine"
          ? createElement(
              StockGraphic,
              _createProps(preset, input, source, frame),
            )
          : preset === "late-type-evidence"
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

function _createProps<Id extends GeneralLiteralPreset>(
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
