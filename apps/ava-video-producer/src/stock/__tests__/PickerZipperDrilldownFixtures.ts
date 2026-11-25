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

/** Picker, zipper, and drilldown presets under checked text-slot checks. */
export type PickerZipperDrilldownPreset =
  | "grouped-value-picker"
  | "keyed-row-zipper"
  | "nested-drilldown-window";

function _createProps<Id extends PickerZipperDrilldownPreset>(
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
 * `grouped-value-picker`, `keyed-row-zipper`, and `nested-drilldown-window`
 * integration suites.
 */
export const PickerZipperDrilldownFixtures = {
  /** Returns declared text slots for one preset and theme source. */
  slots: (
    preset: PickerZipperDrilldownPreset,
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
    preset: PickerZipperDrilldownPreset,
    input: unknown,
    source = getChartSource(),
  ): TextFitReport => {
    return getTextFitReportFromContent({
      item: preset,
      revision: 0,
      slots: PickerZipperDrilldownFixtures.slots(preset, input, source),
    });
  },
  /** Renders one checked SVG frame of the preset under the given theme. */
  render: (
    preset: PickerZipperDrilldownPreset,
    input: unknown,
    source: VideoThemeSource = getChartSource(),
    frame = 150,
  ): string => {
    const graphic =
      preset === "grouped-value-picker"
        ? createElement(
            StockGraphic,
            _createProps(preset, input, source, frame),
          )
        : preset === "keyed-row-zipper"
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
