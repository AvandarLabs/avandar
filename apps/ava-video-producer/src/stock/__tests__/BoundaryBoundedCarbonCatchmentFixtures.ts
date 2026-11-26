import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSchemas } from "../../videoTheme/VideoThemeSchemas/VideoThemeSchemas";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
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
  | "boundary-regrouping-effect"
  | "bounded-location-displacement"
  | "carbon-storage-accounting"
  | "catchment-union-gaps";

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
    id: "boundary-bounded-carbon-catchment",
    label: "Boundary Bounded Carbon Catchment",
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

function _theme(font = "figtreeStudio", lineHeight = 1.5): VideoThemeSource {
  const document = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "boundary-bounded-carbon-catchment-base",
    label: "Boundary Bounded Carbon Catchment Base",
    extends: "classic",
    lineHeights: { md: String(lineHeight), selected: String(lineHeight) },
    other: {
      video: {
        atomic: {
          fontFamily: {
            arial: font,
            courier: font,
            selected: font,
          },
        },
        semantic: {
          text: {
            graphic: {
              data: {
                family: "$atomic.fontFamily.selected",
                size: "$fontSizes.3xs",
                weight: "$atomic.fontWeight.regular",
                lineHeight: "$lineHeights.selected",
                color: "$color.text",
              },
              secondary: {
                family: "$atomic.fontFamily.selected",
                size: "$fontSizes.md",
                weight: "$atomic.fontWeight.regular",
                lineHeight: "$lineHeights.selected",
                color: "$color.textMuted",
              },
            },
          },
        },
      },
    },
  });
  return VideoThemeSnapshots.toSource({
    snapshot: {
      themeId: document.id,
      patches: [],
      documents: [document],
    },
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
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.selected",
                  lineHeight: "$lineHeights.selected",
                  ...(letterSpacing !== undefined
                    ? { letterSpacing: "$atomic.letterSpacing.selected" }
                    : {}),
                  color: "$color.text",
                },
                secondary: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.md",
                  weight: "$atomic.fontWeight.selected",
                  lineHeight: "$lineHeights.selected",
                  color: "$color.textMuted",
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

/**
 * Pure Node preflight and checked SSR render harness for
 * `boundary-regrouping-effect`, `bounded-location-displacement`,
 * `carbon-storage-accounting`, and `catchment-union-gaps` suites.
 */
export const BoundaryBoundedCarbonCatchmentFixtures = {
  /**
   * Returns a schema-validated theme source with graphic data and secondary
   * roles bound to the selected face and line height.
   */
  theme: _theme,
  /**
   * Validates a sparse theme patch through `VideoThemeSchemas` and scopes it
   * over the selected base theme source.
   */
  patchTheme: _patchTheme,
  /**
   * Validates a complete `text.graphic.data` and `secondary` override through
   * `VideoThemeSchemas` and returns the scoped theme source.
   */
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
  render: (
    preset: PresetId,
    input: unknown,
    source: VideoThemeSource = _theme(),
    frame = 150,
  ): string => {
    const graphic =
      preset === "boundary-regrouping-effect"
        ? createElement(
            StockGraphic,
            _createProps(preset, input, source, frame),
          )
        : preset === "bounded-location-displacement"
          ? createElement(
              StockGraphic,
              _createProps(preset, input, source, frame),
            )
          : preset === "carbon-storage-accounting"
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
