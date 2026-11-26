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
  | "school-lunch-tray-composition"
  | "shared-experiment-predictions"
  | "classroom-access-rearrangement"
  | "household-market-choice";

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
    id: "lunch-experiment-classroom-market",
    label: "Lunch Experiment Classroom Market",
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

function _graphicRole(size: string, color: string): GraphicRolePatch {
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
    id: "lunch-experiment-classroom-market-base",
    label: "Lunch Experiment Classroom Market Base",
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

function _buildDataTextPatch(
  options: Readonly<PatchDataTextOptions>,
): VideoThemePatch {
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
  };
  return {
    lineHeights: { selected: String(lineHeight) },
    other: { video: { atomic, semantic } },
  };
}

function _patchDataText(
  options: Readonly<PatchDataTextOptions>,
): VideoThemeSource {
  return _patchTheme({
    font: options.font ?? "figtreeStudio",
    lineHeight: options.lineHeight ?? 1.5,
    patch: _buildDataTextPatch(options),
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
  if (preset === "school-lunch-tray-composition") {
    return createElement(
      StockGraphic,
      _createProps(preset, input, source, frame),
    );
  }
  if (preset === "shared-experiment-predictions") {
    return createElement(
      StockGraphic,
      _createProps(preset, input, source, frame),
    );
  }
  if (preset === "classroom-access-rearrangement") {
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

function _extremeTheme(): VideoThemeSource {
  return _patchDataText({
    font: "inter",
    lineHeight: 3.8,
    weight: 700,
    letterSpacing: 0.35,
    shapeScale: 3,
  });
}

/** Preflight and SSR harness for lunch, experiment, classroom, and market. */
export const LunchExperimentClassroomMarketFixtures = {
  /** Returns the built-in Classic theme source. */
  classic: (): VideoThemeSource => {
    return VideoThemeSnapshots.toSource({
      snapshot: CLASSIC_VIDEO_THEME_SNAPSHOT,
      overrideIds: [],
    });
  },
  /** Returns an extreme curated theme that collapses tight peer clearance. */
  extremeTheme: _extremeTheme,
  /** Returns a validated theme bound to the selected face and line height. */
  theme: _theme,
  /** Validates a sparse theme patch and scopes it over the base theme. */
  patchTheme: _patchTheme,
  /** Validates a `text.graphic.data` override and returns the scoped source. */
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
