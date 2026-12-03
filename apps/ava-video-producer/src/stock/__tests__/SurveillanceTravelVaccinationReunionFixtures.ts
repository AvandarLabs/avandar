import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { match } from "ts-pattern";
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
import { SurveillanceReportingBackfill } from "../presets/SurveillanceReportingBackfill/SurveillanceReportingBackfill";
import { TravelTimeNetworkFrontier } from "../presets/TravelTimeNetworkFrontier/TravelTimeNetworkFrontier";
import { VaccinationSessionBalance } from "../presets/VaccinationSessionBalance/VaccinationSessionBalance";
import { VoluntaryFamilyReunion } from "../presets/VoluntaryFamilyReunion/VoluntaryFamilyReunion";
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
  | "surveillance-reporting-backfill"
  | "travel-time-network-frontier"
  | "vaccination-session-balance"
  | "voluntary-family-reunion";

type PatchDataTextOptions = {
  font?: string;
  lineHeight?: number;
  weight?: number;
  letterSpacing?: number;
  strokeWidth?: number;
};

type PatchThemeOptions = PatchDataTextOptions & { patch: VideoThemePatch };

type GraphicRolePatch = {
  family: string;
  size: string;
  weight: string;
  lineHeight: string;
  color: string;
  letterSpacing?: string;
  stroke?: string;
};

function _createStockGraphicElement(
  preset: PresetId,
  input: unknown,
  source: VideoThemeSource,
  frame: number,
) {
  const theme = makeResolvedVideoThemeFromSource(source);
  return match(preset)
    .with("surveillance-reporting-backfill", (id) => {
      return createElement(StockGraphic, {
        preset: id,
        input: parseStockInput({ preset: id, rawInput: input, theme }),
        frame,
      });
    })
    .with("travel-time-network-frontier", (id) => {
      return createElement(StockGraphic, {
        preset: id,
        input: parseStockInput({ preset: id, rawInput: input, theme }),
        frame,
      });
    })
    .with("vaccination-session-balance", (id) => {
      return createElement(StockGraphic, {
        preset: id,
        input: parseStockInput({ preset: id, rawInput: input, theme }),
        frame,
      });
    })
    .with("voluntary-family-reunion", (id) => {
      return createElement(StockGraphic, {
        preset: id,
        input: parseStockInput({ preset: id, rawInput: input, theme }),
        frame,
      });
    })
    .exhaustive();
}

function _createDirectElement(preset: PresetId, input: unknown, frame: number) {
  const common = { frame, accent: "#9fefca", id: "t" };
  return match(preset)
    .with("surveillance-reporting-backfill", (id) => {
      const parsed =
        stockContracts[id].textLayout.structuralSchema.parse(input);
      return createElement(SurveillanceReportingBackfill, {
        ...common,
        input: parsed,
      });
    })
    .with("travel-time-network-frontier", (id) => {
      const parsed =
        stockContracts[id].textLayout.structuralSchema.parse(input);
      return createElement(TravelTimeNetworkFrontier, {
        ...common,
        input: parsed,
      });
    })
    .with("vaccination-session-balance", (id) => {
      const parsed =
        stockContracts[id].textLayout.structuralSchema.parse(input);
      return createElement(VaccinationSessionBalance, {
        ...common,
        input: parsed,
      });
    })
    .with("voluntary-family-reunion", (id) => {
      const parsed =
        stockContracts[id].textLayout.structuralSchema.parse(input);
      return createElement(VoluntaryFamilyReunion, {
        ...common,
        input: parsed,
      });
    })
    .exhaustive();
}

function _validatePatchDocument(patch: VideoThemePatch): VideoThemePatch {
  const parsed = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "surveillance-travel-vaccination-reunion",
    label: "Surveillance Travel Vaccination Reunion",
    extends: "classic",
    ...patch,
  });
  return {
    ...(parsed.fontSizes ? { fontSizes: parsed.fontSizes } : {}),
    ...(parsed.lineHeights ? { lineHeights: parsed.lineHeights } : {}),
    ...(parsed.other ? { other: parsed.other } : {}),
  };
}

function _createGraphicRoles(
  weight: string,
  letterSpacing?: string,
  stroke?: string,
): Record<string, GraphicRolePatch> {
  const createRole = (
    size: string,
    color = "$color.text",
  ): GraphicRolePatch => {
    return {
      family: "$atomic.fontFamily.selected",
      size,
      weight,
      lineHeight: "$lineHeights.selected",
      color,
    };
  };
  return {
    body: createRole("$fontSizes.2xl"),
    label: createRole("$fontSizes.md"),
    data: {
      ...createRole("$fontSizes.3xs"),
      ...(letterSpacing ? { letterSpacing } : {}),
      ...(stroke ? { stroke } : {}),
    },
    secondary: createRole("$fontSizes.md", "$color.textMuted"),
    value: createRole("$fontSizes.xs"),
    question: createRole("$fontSizes.6xl"),
  };
}

function _createThemeSource({
  font = "figtreeStudio",
  lineHeight = 1.5,
  weight = 400,
  letterSpacing,
  strokeWidth,
}: Readonly<PatchDataTextOptions> = {}): VideoThemeSource {
  const tracking =
    letterSpacing !== undefined ? "$atomic.letterSpacing.selected" : undefined;
  const stroke =
    strokeWidth !== undefined ? "$atomic.strokeWidth.selected" : undefined;
  const document = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "surveillance-travel-vaccination-reunion-base",
    label: "Surveillance Travel Vaccination Reunion Base",
    extends: "classic",
    lineHeights: { md: String(lineHeight), selected: String(lineHeight) },
    other: {
      video: {
        atomic: {
          fontFamily: { arial: font, courier: font, selected: font },
          fontWeight: { selected: weight },
          ...(tracking ? { letterSpacing: { selected: letterSpacing } } : {}),
          ...(stroke ? { strokeWidth: { selected: strokeWidth } } : {}),
        },
        semantic: {
          text: {
            graphic: _createGraphicRoles(
              "$atomic.fontWeight.selected",
              tracking,
              stroke,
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

function _theme(font = "figtreeStudio", lineHeight = 1.5): VideoThemeSource {
  return _createThemeSource({ font, lineHeight });
}

function _patchTheme(options: Readonly<PatchThemeOptions>): VideoThemeSource {
  const { patch, ...baseOptions } = options;
  return getScopedVideoThemeSource({
    outer: _createThemeSource(baseOptions),
    inner: { patches: [_validatePatchDocument(patch)] },
  });
}

function _patchDataText(
  options: Readonly<PatchDataTextOptions>,
): VideoThemeSource {
  return _createThemeSource(options);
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

function _paintWithTheme(
  source: VideoThemeSource,
  child: ReturnType<typeof createElement>,
): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: child,
    }),
  );
}

/**
 * Pure Node preflight and checked SSR render harness for
 * `surveillance-reporting-backfill`, `travel-time-network-frontier`,
 * `vaccination-session-balance`, and `voluntary-family-reunion`.
 */
export const SurveillanceTravelVaccinationReunionFixtures = {
  /** Returns the built-in Classic theme source. */
  classic: (): VideoThemeSource => {
    return VideoThemeSnapshots.toSource({
      snapshot: CLASSIC_VIDEO_THEME_SNAPSHOT,
      overrideIds: [],
    });
  },
  /** Returns a validated theme source with all graphic roles aligned. */
  theme: _theme,
  /** Validates and scopes a sparse patch over the selected base theme. */
  patchTheme: _patchTheme,
  /** Validates graphic typography overrides for all graphic roles. */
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
  /** Renders one checked SVG frame via `parseStockInput` and `StockGraphic`. */
  render: (
    preset: PresetId,
    input: unknown,
    source: VideoThemeSource = _theme(),
    frame = 150,
  ): string => {
    return _paintWithTheme(
      source,
      _createStockGraphicElement(preset, input, source, frame),
    );
  },
  /** Renders the preset component directly so checked paint slots throw. */
  renderDirect: (
    preset: PresetId,
    input: unknown,
    source: VideoThemeSource = _theme(),
    frame = 150,
  ): string => {
    const child = _createDirectElement(preset, input, frame);
    return _paintWithTheme(source, createElement("svg", null, child));
  },
};
