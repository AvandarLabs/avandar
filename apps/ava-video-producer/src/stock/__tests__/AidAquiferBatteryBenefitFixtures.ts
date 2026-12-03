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
  | "aid-cargo-mode-handoff"
  | "aquifer-allocation-balance"
  | "battery-dispatch-balance"
  | "benefit-shortfall-correction";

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

type GraphicRolePatch = {
  family: string;
  size: string;
  weight: string;
  lineHeight: string;
  color: string;
  letterSpacing?: string;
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
  const {
    schemaVersion: _schemaVersion,
    id: _id,
    label: _label,
    extends: _extends,
    ...validatedPatch
  } = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "aid-aquifer-battery-benefit",
    label: "Aid Aquifer Battery Benefit",
    extends: "classic",
    ...patch,
  });
  return validatedPatch;
}

function _graphicRole(
  size: string,
  color: string,
  weight = "$atomic.fontWeight.regular",
  letterSpacing?: string,
): GraphicRolePatch {
  return {
    family: "$atomic.fontFamily.selected",
    size,
    weight,
    lineHeight: "$lineHeights.selected",
    color,
    ...(letterSpacing ? { letterSpacing } : {}),
  };
}

function _buildGraphicRoles(
  weight: string,
  letterSpacing: string | undefined,
): Record<string, GraphicRolePatch> {
  return {
    body: _graphicRole("$fontSizes.2xl", "$color.text", weight),
    data: _graphicRole("$fontSizes.3xs", "$color.text", weight, letterSpacing),
    secondary: _graphicRole("$fontSizes.md", "$color.textMuted", weight),
    value: _graphicRole("$fontSizes.xs", "$color.text", weight),
  };
}

function _theme(font = "figtreeStudio", lineHeight = 1.5): VideoThemeSource {
  const document = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "aid-aquifer-battery-benefit-base",
    label: "Aid Aquifer Battery Benefit Base",
    extends: "classic",
    lineHeights: { md: String(lineHeight), selected: String(lineHeight) },
    other: {
      video: {
        atomic: {
          fontFamily: { arial: font, courier: font, selected: font },
        },
        semantic: {
          text: {
            graphic: _buildGraphicRoles(
              "$atomic.fontWeight.regular",
              undefined,
            ),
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
  const tracking =
    letterSpacing !== undefined ? "$atomic.letterSpacing.selected" : undefined;
  return _patchTheme({
    font,
    lineHeight,
    patch: {
      lineHeights: { selected: String(lineHeight) },
      other: {
        video: {
          atomic: {
            fontFamily: { selected: font },
            fontWeight: { regular: weight, selected: weight },
            ...(letterSpacing !== undefined
              ? { letterSpacing: { selected: letterSpacing } }
              : {}),
          },
          semantic: {
            text: {
              graphic: _buildGraphicRoles(
                "$atomic.fontWeight.selected",
                tracking,
              ),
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
      canvas: STOCK_TEXT_CANVAS,
    }),
  ];
}

function _createGraphicElement(
  preset: PresetId,
  input: unknown,
  source: VideoThemeSource,
  frame: number,
): ReturnType<typeof createElement> {
  const props =
    preset === "aid-cargo-mode-handoff"
      ? _createProps(preset, input, source, frame)
      : preset === "aquifer-allocation-balance"
        ? _createProps(preset, input, source, frame)
        : preset === "battery-dispatch-balance"
          ? _createProps(preset, input, source, frame)
          : _createProps(preset, input, source, frame);
  return createElement(StockGraphic, props);
}

/**
 * Pure Node preflight and checked SSR render harness for
 * `aid-cargo-mode-handoff`, `aquifer-allocation-balance`,
 * `battery-dispatch-balance`, and `benefit-shortfall-correction` suites.
 */
export const AidAquiferBatteryBenefitFixtures = {
  /** Returns the built-in Classic theme source. */
  classic: (): VideoThemeSource => {
    return VideoThemeSnapshots.toSource({
      snapshot: CLASSIC_VIDEO_THEME_SNAPSHOT,
      overrideIds: [],
    });
  },
  /**
   * Returns a schema-validated theme source with every graphic text role
   * bound to the selected face and line height.
   */
  theme: _theme,
  /**
   * Validates a sparse theme patch through `VideoThemeSchemas` and scopes it
   * over the selected base theme source.
   */
  patchTheme: _patchTheme,
  /**
   * Validates a graphic typography override through `VideoThemeSchemas`,
   * aligning `body`, `data`, `secondary`, and `value` to the selected face,
   * weight, and line height.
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
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source,
        element: "none",
        children: _createGraphicElement(preset, input, source, frame),
      }),
    );
  },
};
