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
import { SavedSeedSeasonReturn } from "../presets/SavedSeedSeasonReturn/SavedSeedSeasonReturn";
import { SchoolTransitionRehearsal } from "../presets/SchoolTransitionRehearsal/SchoolTransitionRehearsal";
import { SharedWorkshopBooking } from "../presets/SharedWorkshopBooking/SharedWorkshopBooking";
import { ShelterUsableAreaCapacity } from "../presets/ShelterUsableAreaCapacity/ShelterUsableAreaCapacity";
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
  | "saved-seed-season-return"
  | "school-transition-rehearsal"
  | "shared-workshop-booking"
  | "shelter-usable-area-capacity";

type PatchThemeOptions = {
  font?: string;
  lineHeight?: number;
  weight?: number;
  patch: VideoThemePatch;
};

type PatchDataTextOptions = {
  font?: string;
  lineHeight?: number;
  weight?: number;
  letterSpacing?: number;
  strokeWidth?: number;
};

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
    .with("saved-seed-season-return", (id) => {
      return createElement(StockGraphic, {
        preset: id,
        input: parseStockInput({ preset: id, rawInput: input, theme }),
        frame,
      });
    })
    .with("school-transition-rehearsal", (id) => {
      return createElement(StockGraphic, {
        preset: id,
        input: parseStockInput({ preset: id, rawInput: input, theme }),
        frame,
      });
    })
    .with("shared-workshop-booking", (id) => {
      return createElement(StockGraphic, {
        preset: id,
        input: parseStockInput({ preset: id, rawInput: input, theme }),
        frame,
      });
    })
    .with("shelter-usable-area-capacity", (id) => {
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
    .with("saved-seed-season-return", (id) => {
      const parsed =
        stockContracts[id].textLayout.structuralSchema.parse(input);
      return createElement(SavedSeedSeasonReturn, { ...common, input: parsed });
    })
    .with("school-transition-rehearsal", (id) => {
      const parsed =
        stockContracts[id].textLayout.structuralSchema.parse(input);
      return createElement(SchoolTransitionRehearsal, {
        ...common,
        input: parsed,
      });
    })
    .with("shared-workshop-booking", (id) => {
      const parsed =
        stockContracts[id].textLayout.structuralSchema.parse(input);
      return createElement(SharedWorkshopBooking, { ...common, input: parsed });
    })
    .with("shelter-usable-area-capacity", (id) => {
      const parsed =
        stockContracts[id].textLayout.structuralSchema.parse(input);
      return createElement(ShelterUsableAreaCapacity, {
        ...common,
        input: parsed,
      });
    })
    .exhaustive();
}

function _validatePatchDocument(patch: VideoThemePatch): VideoThemePatch {
  const parsed = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "seed-school-workshop-shelter",
    label: "Seed School Workshop Shelter",
    extends: "classic",
    ...patch,
  });
  return {
    ...(parsed.lineHeights ? { lineHeights: parsed.lineHeights } : {}),
    ...(parsed.other ? { other: parsed.other } : {}),
  };
}

function _createGraphicRoles(
  weight: string,
  letterSpacing?: string,
  stroke?: string,
): Record<string, GraphicRolePatch> {
  const role = (size: string, color = "$color.text"): GraphicRolePatch => {
    return {
      family: "$atomic.fontFamily.selected",
      size,
      weight,
      lineHeight: "$lineHeights.selected",
      color,
    };
  };
  return {
    body: role("$fontSizes.2xl"),
    label: role("$fontSizes.md"),
    data: {
      ...role("$fontSizes.3xs"),
      ...(letterSpacing ? { letterSpacing } : {}),
      ...(stroke ? { stroke } : {}),
    },
    secondary: role("$fontSizes.md", "$color.textMuted"),
    value: role("$fontSizes.xs"),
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
    id: "seed-school-workshop-shelter-base",
    label: "Seed School Workshop Shelter Base",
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

function _patchTheme({
  font = "figtreeStudio",
  lineHeight = 1.5,
  weight = 400,
  patch,
}: Readonly<PatchThemeOptions>): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: _createThemeSource({ font, lineHeight, weight }),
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
 * `saved-seed-season-return`, `school-transition-rehearsal`,
 * `shared-workshop-booking`, and `shelter-usable-area-capacity`.
 */
export const SeedSchoolWorkshopShelterFixtures = {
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
