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
import { MinimumCountMapSuppression } from "../presets/MinimumCountMapSuppression/MinimumCountMapSuppression";
import { MissedVisitReconnect } from "../presets/MissedVisitReconnect/MissedVisitReconnect";
import { MobileClinicRelocation } from "../presets/MobileClinicRelocation/MobileClinicRelocation";
import { OutreachHouseholdRevisits } from "../presets/OutreachHouseholdRevisits/OutreachHouseholdRevisits";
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
  | "minimum-count-map-suppression"
  | "missed-visit-reconnect"
  | "mobile-clinic-relocation"
  | "outreach-household-revisits";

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
    .with("minimum-count-map-suppression", (id) => {
      return createElement(StockGraphic, {
        preset: id,
        input: parseStockInput({ preset: id, rawInput: input, theme }),
        frame,
      });
    })
    .with("missed-visit-reconnect", (id) => {
      return createElement(StockGraphic, {
        preset: id,
        input: parseStockInput({ preset: id, rawInput: input, theme }),
        frame,
      });
    })
    .with("mobile-clinic-relocation", (id) => {
      return createElement(StockGraphic, {
        preset: id,
        input: parseStockInput({ preset: id, rawInput: input, theme }),
        frame,
      });
    })
    .with("outreach-household-revisits", (id) => {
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
    .with("minimum-count-map-suppression", (id) => {
      const parsed =
        stockContracts[id].textLayout.structuralSchema.parse(input);
      return createElement(MinimumCountMapSuppression, {
        ...common,
        input: parsed,
      });
    })
    .with("missed-visit-reconnect", (id) => {
      const parsed =
        stockContracts[id].textLayout.structuralSchema.parse(input);
      return createElement(MissedVisitReconnect, { ...common, input: parsed });
    })
    .with("mobile-clinic-relocation", (id) => {
      const parsed =
        stockContracts[id].textLayout.structuralSchema.parse(input);
      return createElement(MobileClinicRelocation, {
        ...common,
        input: parsed,
      });
    })
    .with("outreach-household-revisits", (id) => {
      const parsed =
        stockContracts[id].textLayout.structuralSchema.parse(input);
      return createElement(OutreachHouseholdRevisits, {
        ...common,
        input: parsed,
      });
    })
    .exhaustive();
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
    id: "suppression-reconnect-clinic-revisits",
    label: "Suppression Reconnect Clinic Revisits",
    extends: "classic",
    ...patch,
  });
  return validatedPatch;
}

function _createGraphicRole(
  size: string,
  color: string,
  weight = "$atomic.fontWeight.regular",
  letterSpacing?: string,
  stroke?: string,
): GraphicRolePatch {
  return {
    family: "$atomic.fontFamily.selected",
    size,
    weight,
    lineHeight: "$lineHeights.selected",
    color,
    ...(letterSpacing ? { letterSpacing } : {}),
    ...(stroke ? { stroke } : {}),
  };
}

function _createGraphicRoles(
  weight: string,
  letterSpacing: string | undefined,
  stroke: string | undefined,
): Record<string, GraphicRolePatch> {
  return {
    body: _createGraphicRole("$fontSizes.2xl", "$color.text", weight),
    label: _createGraphicRole("$fontSizes.md", "$color.text", weight),
    data: _createGraphicRole(
      "$fontSizes.3xs",
      "$color.text",
      weight,
      letterSpacing,
      stroke,
    ),
    secondary: _createGraphicRole("$fontSizes.md", "$color.textMuted", weight),
    value: _createGraphicRole("$fontSizes.xs", "$color.text", weight),
  };
}

function _theme(font = "figtreeStudio", lineHeight = 1.5): VideoThemeSource {
  const document = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "suppression-reconnect-clinic-revisits-base",
    label: "Suppression Reconnect Clinic Revisits Base",
    extends: "classic",
    lineHeights: { md: String(lineHeight), selected: String(lineHeight) },
    other: {
      video: {
        atomic: { fontFamily: { arial: font, courier: font, selected: font } },
        semantic: {
          text: {
            graphic: _createGraphicRoles(
              "$atomic.fontWeight.regular",
              undefined,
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
  strokeWidth,
}: Readonly<PatchDataTextOptions>): VideoThemeSource {
  const tracking =
    letterSpacing !== undefined ? "$atomic.letterSpacing.selected" : undefined;
  const stroke =
    strokeWidth !== undefined ? "$atomic.strokeWidth.selected" : undefined;
  const atomic = {
    fontFamily: { selected: font },
    fontWeight: { selected: weight },
    ...(tracking ? { letterSpacing: { selected: letterSpacing } } : {}),
    ...(stroke ? { strokeWidth: { selected: strokeWidth } } : {}),
  };
  const graphic = _createGraphicRoles(
    "$atomic.fontWeight.selected",
    tracking,
    stroke,
  );
  return _patchTheme({
    font,
    lineHeight,
    patch: {
      lineHeights: { selected: String(lineHeight) },
      other: { video: { atomic, semantic: { text: { graphic } } } },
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
 * Pure Node preflight and checked SSR render harness for social-sector stock
 * presets `minimum-count-map-suppression`, `missed-visit-reconnect`,
 * `mobile-clinic-relocation`, and `outreach-household-revisits`.
 */
export const SuppressionReconnectClinicRevisitsFixtures = {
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
