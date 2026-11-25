import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSchemas } from "../../videoTheme/VideoThemeSchemas/VideoThemeSchemas";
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

type ConflictLatchBlocksReportPreset =
  | "qualify-apparent-conflict"
  | "readiness-latch"
  | "repeating-blocks-to-table"
  | "report-page-bind";

function _createProps<Id extends ConflictLatchBlocksReportPreset>(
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

function _theme(font = "figtreeStudio", lineHeight = 1.5): VideoThemeSource {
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
                    mark: {
                      family: "$atomic.fontFamily.selected",
                      lineHeight,
                    },
                    smallCaption: {
                      family: "$atomic.fontFamily.selected",
                      lineHeight,
                    },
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
}

function _slots(
  preset: ConflictLatchBlocksReportPreset,
  input: unknown,
  source: VideoThemeSource = _theme(),
): TextSlot[] {
  const contract = stockContracts[preset];
  const capability = "textLayout" in contract ? contract.textLayout : undefined;
  assert.ok(capability, `${preset} must declare every painted label`);
  return [
    ...capability.getSlots({
      input,
      theme: makeResolvedVideoThemeFromSource(source),
      canvas: { width: 960, height: 600 },
    }),
  ];
}

/**
 * Pure Node preflight and checked SSR render harness for
 * `qualify-apparent-conflict`, `readiness-latch`,
 * `repeating-blocks-to-table`, and `report-page-bind` integration suites.
 */
export const ConflictLatchBlocksReportFixtures = {
  /**
   * Returns a curated theme source with `mark`, `smallCaption`, and `value`
   * patched alongside the standard graphic roles so raw-text presets run
   * completely on the selected face.
   */
  theme: _theme,
  /**
   * Validates a sparse theme document under `VideoThemeSchemas` so boundary
   * tests never rely on out-of-schema token literals.
   */
  validateDocument: (video: Record<string, unknown>): void => {
    VideoThemeSchemas.parseVideoThemeDocument({
      schemaVersion: 1,
      id: "unit-6e14-boundary",
      label: "Unit 6e14 boundary",
      extends: "classic",
      other: { video },
    });
  },
  /** Returns declared text slots for one preset and theme source. */
  slots: _slots,
  /** Runs pure Node text-fit preflight over every declared slot. */
  report: (
    preset: ConflictLatchBlocksReportPreset,
    input: unknown,
    source: VideoThemeSource = _theme(),
  ): TextFitReport => {
    return getTextFitReportFromContent({
      item: preset,
      revision: 0,
      slots: _slots(preset, input, source),
    });
  },
  /** Renders one checked SVG frame of the preset under the given theme. */
  render: (
    preset: ConflictLatchBlocksReportPreset,
    input: unknown,
    source: VideoThemeSource = _theme(),
    frame = 150,
  ): string => {
    // Each branch narrows `StockGraphic`'s discriminated union for TypeScript.
    const graphic =
      preset === "qualify-apparent-conflict"
        ? createElement(
            StockGraphic,
            _createProps(preset, input, source, frame),
          )
        : preset === "readiness-latch"
          ? createElement(
              StockGraphic,
              _createProps(preset, input, source, frame),
            )
          : preset === "repeating-blocks-to-table"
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
