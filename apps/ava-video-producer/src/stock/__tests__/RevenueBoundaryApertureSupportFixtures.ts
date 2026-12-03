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

type Unit6e15Preset =
  | "term-limited-revenue-share"
  | "protected-work-boundary"
  | "scope-aperture"
  | "support-request-response";

function _createProps<Id extends Unit6e15Preset>(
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
  preset: Unit6e15Preset,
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
 * `term-limited-revenue-share`, `protected-work-boundary`, `scope-aperture`,
 * and `support-request-response` integration suites.
 */
export const RevenueBoundaryApertureSupportFixtures = {
  /**
   * Returns a curated theme source with all graphic text roles bound to the
   * selected face so presets run completely on one typography policy.
   */
  theme: _theme,
  /**
   * Validates a sparse theme document under `VideoThemeSchemas` so boundary
   * tests never rely on out-of-schema token literals.
   */
  validateDocument: (video: Record<string, unknown>): void => {
    VideoThemeSchemas.parseVideoThemeDocument({
      schemaVersion: 1,
      id: "unit-6e15-boundary",
      label: "Unit 6e15 boundary",
      extends: "classic",
      other: { video },
    });
  },
  /** Returns declared text slots for one preset and theme source. */
  slots: _slots,
  /** Runs pure Node text-fit preflight over every declared slot. */
  report: (
    preset: Unit6e15Preset,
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
    preset: Unit6e15Preset,
    input: unknown,
    source: VideoThemeSource = _theme(),
    frame = 150,
  ): string => {
    // Each branch narrows `StockGraphic`'s discriminated union for TypeScript.
    const graphic =
      preset === "term-limited-revenue-share"
        ? createElement(
            StockGraphic,
            _createProps(preset, input, source, frame),
          )
        : preset === "protected-work-boundary"
          ? createElement(
              StockGraphic,
              _createProps(preset, input, source, frame),
            )
          : preset === "scope-aperture"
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
