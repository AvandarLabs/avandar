import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSchemas } from "../../videoTheme/VideoThemeSchemas/VideoThemeSchemas";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import {
  CLASSIC_VIDEO_THEME_SNAPSHOT,
  VideoThemeSnapshots,
} from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { STOCK_TEXT_CANVAS } from "../primitives/stockTextSlots";
import { stockContracts } from "../registry/stockContracts";
import { StockGraphic } from "../StockGraphic/StockGraphic";
import type {
  VideoThemePatch,
  VideoThemeSource,
} from "../../videoTheme/videoTheme.types";
import type {
  TextFitReport,
  TextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";

type PresetId =
  | "person-led-support-calendar"
  | "pooled-donor-allocation"
  | "charge-reference-alignment"
  | "gis-layer-intersection-tally";

type PatchThemeOptions = {
  font?: string;
  lineHeight?: number;
  patch: VideoThemePatch;
};

type PatchDataTextOptions = {
  font?: string;
  lineHeight?: number;
  weight?: number;
  letterSpacing?: number;
};

function _createProps<Id extends PresetId>(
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

function _validatePatchDocument(patch: VideoThemePatch): VideoThemePatch {
  const parsed = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "support-allocation-alignment-gis",
    label: "Support Allocation Alignment Gis",
    extends: "classic",
    ...patch,
  });
  const {
    schemaVersion: _schemaVersion,
    id: _id,
    label: _label,
    extends: _extends,
    ...validatedPatch
  } = parsed;
  return validatedPatch;
}

function _graphicRole(size: string, color: string) {
  return {
    family: "$atomic.fontFamily.selected",
    size,
    weight: "$atomic.fontWeight.regular",
    lineHeight: "$lineHeights.selected",
    color,
  };
}

function _theme(font = "figtreeStudio", lineHeight = 1.5): VideoThemeSource {
  const document = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "support-allocation-alignment-gis-base",
    label: "Support Allocation Alignment Gis Base",
    extends: "classic",
    lineHeights: { md: String(lineHeight), selected: String(lineHeight) },
    other: {
      video: {
        atomic: {
          fontFamily: { arial: font, courier: font, selected: font },
        },
        semantic: {
          text: {
            graphic: {
              data: _graphicRole("$fontSizes.3xs", "$color.text"),
              secondary: _graphicRole("$fontSizes.md", "$color.textMuted"),
              value: _graphicRole("$fontSizes.xs", "$color.text"),
            },
          },
        },
      },
    },
  });
  return VideoThemeSnapshots.toSource({
    snapshot: { themeId: document.id, patches: [], documents: [document] },
    overrideIds: [],
  });
}

function _patchTheme({
  font = "figtreeStudio",
  lineHeight = 1.5,
  patch,
}: Readonly<PatchThemeOptions>): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: _theme(font, lineHeight),
    inner: { patches: [_validatePatchDocument(patch)] },
  });
}

function _patchDataText({
  font = "figtreeStudio",
  lineHeight = 1.5,
  weight = 400,
  letterSpacing,
}: Readonly<PatchDataTextOptions>): VideoThemeSource {
  return _patchTheme({
    font,
    lineHeight,
    patch: {
      lineHeights: { selected: String(lineHeight) },
      other: {
        video: {
          atomic: {
            fontFamily: { selected: font },
            fontWeight: { selected: weight },
            ...(letterSpacing !== undefined
              ? { letterSpacing: { selected: letterSpacing } }
              : {}),
          },
          semantic: {
            text: {
              graphic: {
                data: {
                  ..._graphicRole("$fontSizes.3xs", "$color.text"),
                  weight: "$atomic.fontWeight.selected",
                  ...(letterSpacing !== undefined
                    ? { letterSpacing: "$atomic.letterSpacing.selected" }
                    : {}),
                },
              },
            },
          },
        },
      },
    },
  });
}

function _slots(
  preset: PresetId,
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
      canvas: {
        width: STOCK_TEXT_CANVAS.width,
        height: STOCK_TEXT_CANVAS.height,
      },
    }),
  ];
}

function _render(
  preset: PresetId,
  input: unknown,
  source: VideoThemeSource = _theme(),
  frame = 150,
): string {
  const graphic =
    preset === "person-led-support-calendar"
      ? createElement(StockGraphic, _createProps(preset, input, source, frame))
      : preset === "pooled-donor-allocation"
        ? createElement(
            StockGraphic,
            _createProps(preset, input, source, frame),
          )
        : preset === "charge-reference-alignment"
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
}

function _extremeTheme(): VideoThemeSource {
  return _patchTheme({
    font: "inter",
    lineHeight: 3.8,
    patch: {
      other: {
        video: {
          atomic: {
            fontWeight: { selected: 700 },
            letterSpacing: { wideExtreme: 0.35 },
            multiplier: { max: 3 },
          },
          semantic: {
            corner: { scale: "$atomic.multiplier.max" },
            stroke: { scale: "$atomic.multiplier.max" },
            text: {
              graphic: {
                data: {
                  ..._graphicRole("$fontSizes.3xs", "$color.text"),
                  weight: "$atomic.fontWeight.selected",
                  letterSpacing: "$atomic.letterSpacing.wideExtreme",
                },
              },
            },
          },
        },
      },
    },
  });
}

/**
 * Pure Node preflight and checked SSR render harness for
 * `person-led-support-calendar`, `pooled-donor-allocation`,
 * `charge-reference-alignment`, and `gis-layer-intersection-tally`.
 */
export const SupportAllocationAlignmentGisFixtures = {
  /** Returns the built-in Classic theme source. */
  classic: (): VideoThemeSource => {
    return VideoThemeSnapshots.toSource({
      snapshot: CLASSIC_VIDEO_THEME_SNAPSHOT,
      overrideIds: [],
    });
  },
  /** Returns an extreme curated theme that collapses tight peer clearance. */
  extremeTheme: _extremeTheme,
  /** Returns a validated theme source bound to `font` and `lineHeight`. */
  theme: _theme,
  /** Validates a sparse patch via `VideoThemeSchemas` over the base theme. */
  patchTheme: _patchTheme,
  /** Validates a `text.graphic.data` override via `VideoThemeSchemas`. */
  patchDataText: _patchDataText,
  /** Returns declared text slots for one preset and theme source. */
  slots: _slots,
  /** Runs pure Node text-fit preflight over every declared slot. */
  report: (
    preset: PresetId,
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
  render: _render,
};
