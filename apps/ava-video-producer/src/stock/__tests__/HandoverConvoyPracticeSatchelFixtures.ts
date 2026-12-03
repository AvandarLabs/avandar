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
  | "recipient-confirmed-handover"
  | "convoy-route-detour"
  | "practice-to-work-sample"
  | "school-cost-satchel";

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
  shapeScale?: number;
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
    schemaVersion: _v,
    id: _id,
    label: _l,
    extends: _e,
    ...validated
  } = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "handover-convoy-practice-satchel",
    label: "Handover Convoy Practice Satchel",
    extends: "classic",
    ...patch,
  });
  return validated;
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

function _theme(font = "figtreeStudio", lineHeight = 1.5): VideoThemeSource {
  const document = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "handover-convoy-practice-satchel-base",
    label: "Handover Convoy Practice Satchel Base",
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

function _buildGraphicRoleOverrides(
  letterSpacing: number | undefined,
): Record<string, GraphicRolePatch> {
  const weight = "$atomic.fontWeight.selected";
  const tracking =
    letterSpacing !== undefined ? "$atomic.letterSpacing.selected" : undefined;
  return {
    data: _graphicRole("$fontSizes.3xs", "$color.text", weight, tracking),
    secondary: _graphicRole("$fontSizes.md", "$color.textMuted", weight),
    value: _graphicRole("$fontSizes.xs", "$color.text", weight),
  };
}

function _patchDataText(
  options: Readonly<PatchDataTextOptions>,
): VideoThemeSource {
  const { letterSpacing, shapeScale, weight = 400 } = options;
  const font = options.font ?? "figtreeStudio";
  const lineHeight = options.lineHeight ?? 1.5;
  const atomic = {
    fontFamily: { selected: font },
    fontWeight: { selected: weight },
    ...(letterSpacing !== undefined
      ? { letterSpacing: { selected: letterSpacing } }
      : {}),
    ...(shapeScale !== undefined ? { multiplier: { shape: shapeScale } } : {}),
  };
  const semantic = {
    ...(shapeScale !== undefined
      ? {
          corner: { scale: "$atomic.multiplier.shape" },
          stroke: { scale: "$atomic.multiplier.shape" },
        }
      : {}),
    text: { graphic: _buildGraphicRoleOverrides(letterSpacing) },
  };
  return _patchTheme({
    font,
    lineHeight,
    patch: {
      lineHeights: { selected: String(lineHeight) },
      other: { video: { atomic, semantic } },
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
  if (preset === "recipient-confirmed-handover") {
    return createElement(
      StockGraphic,
      _createProps(preset, input, source, frame),
    );
  }
  if (preset === "convoy-route-detour") {
    return createElement(
      StockGraphic,
      _createProps(preset, input, source, frame),
    );
  }
  if (preset === "practice-to-work-sample") {
    return createElement(
      StockGraphic,
      _createProps(preset, input, source, frame),
    );
  }
  return createElement(
    StockGraphic,
    _createProps(preset, input, source, frame),
  );
}

/** Preflight and SSR harness for handover, convoy, practice, and satchel. */
export const HandoverConvoyPracticeSatchelFixtures = {
  /** Returns the built-in Classic theme source. */
  classic: (): VideoThemeSource => {
    return VideoThemeSnapshots.toSource({
      snapshot: CLASSIC_VIDEO_THEME_SNAPSHOT,
      overrideIds: [],
    });
  },
  /** Returns an extreme curated theme that collapses tight peer clearance. */
  extremeTheme: (): VideoThemeSource => {
    return _patchDataText({
      font: "inter",
      lineHeight: 3.8,
      weight: 700,
      letterSpacing: 0.35,
      shapeScale: 3,
    });
  },
  /** Returns a validated theme bound to the selected face and line height. */
  theme: _theme,
  /** Validates a sparse theme patch and scopes it over the base theme. */
  patchTheme: _patchTheme,
  /** Validates typography overrides for `data`, `secondary`, and `value`. */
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
