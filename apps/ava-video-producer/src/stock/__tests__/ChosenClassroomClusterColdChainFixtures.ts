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
import { ChosenServiceAccess } from "../presets/ChosenServiceAccess/ChosenServiceAccess";
import { ClassroomDayPresence } from "../presets/ClassroomDayPresence/ClassroomDayPresence";
import { ClusterEpicurveLink } from "../presets/ClusterEpicurveLink/ClusterEpicurveLink";
import { ColdChainCustody } from "../presets/ColdChainCustody/ColdChainCustody";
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
  | "chosen-service-access"
  | "classroom-day-presence"
  | "cluster-epicurve-link"
  | "cold-chain-custody";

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
function _createStockGraphicElement(
  preset: PresetId,
  input: unknown,
  source: VideoThemeSource,
  frame: number,
) {
  const theme = makeResolvedVideoThemeFromSource(source);
  return match(preset)
    .with("chosen-service-access", (id) => {
      return createElement(StockGraphic, {
        preset: id,
        input: parseStockInput({ preset: id, rawInput: input, theme }),
        frame,
      });
    })
    .with("classroom-day-presence", (id) => {
      return createElement(StockGraphic, {
        preset: id,
        input: parseStockInput({ preset: id, rawInput: input, theme }),
        frame,
      });
    })
    .with("cluster-epicurve-link", (id) => {
      return createElement(StockGraphic, {
        preset: id,
        input: parseStockInput({ preset: id, rawInput: input, theme }),
        frame,
      });
    })
    .with("cold-chain-custody", (id) => {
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
    .with("chosen-service-access", (id) => {
      const parsed =
        stockContracts[id].textLayout.structuralSchema.parse(input);
      return createElement(ChosenServiceAccess, { ...common, input: parsed });
    })
    .with("classroom-day-presence", (id) => {
      const parsed =
        stockContracts[id].textLayout.structuralSchema.parse(input);
      return createElement(ClassroomDayPresence, { ...common, input: parsed });
    })
    .with("cluster-epicurve-link", (id) => {
      const parsed =
        stockContracts[id].textLayout.structuralSchema.parse(input);
      return createElement(ClusterEpicurveLink, { ...common, input: parsed });
    })
    .with("cold-chain-custody", (id) => {
      const parsed =
        stockContracts[id].textLayout.structuralSchema.parse(input);
      return createElement(ColdChainCustody, { ...common, input: parsed });
    })
    .exhaustive();
}

function _validatePatchDocument(patch: VideoThemePatch): VideoThemePatch {
  const {
    schemaVersion: _s,
    id: _i,
    label: _l,
    extends: _e,
    ...validatedPatch
  } = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "chosen-classroom-cluster-cold-chain",
    label: "Chosen Classroom Cluster Cold Chain",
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

function _createGraphicRoles(
  weight: string,
  letterSpacing: string | undefined,
): Record<string, GraphicRolePatch> {
  return {
    body: _createGraphicRole("$fontSizes.2xl", "$color.text", weight),
    data: _createGraphicRole(
      "$fontSizes.3xs",
      "$color.text",
      weight,
      letterSpacing,
    ),
    secondary: _createGraphicRole("$fontSizes.md", "$color.textMuted", weight),
    value: _createGraphicRole("$fontSizes.xs", "$color.text", weight),
  };
}

function _theme(font = "figtreeStudio", lineHeight = 1.5): VideoThemeSource {
  const document = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "chosen-classroom-cluster-cold-chain-base",
    label: "Chosen Classroom Cluster Cold Chain Base",
    extends: "classic",
    lineHeights: { md: String(lineHeight), selected: String(lineHeight) },
    other: {
      video: {
        atomic: {
          fontFamily: { arial: font, courier: font, selected: font },
        },
        semantic: {
          text: {
            graphic: _createGraphicRoles(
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
            fontWeight: { selected: weight },
            ...(letterSpacing !== undefined
              ? { letterSpacing: { selected: letterSpacing } }
              : {}),
          },
          semantic: {
            text: {
              graphic: _createGraphicRoles(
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

function _renderWithTheme(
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
 * `chosen-service-access`, `classroom-day-presence`, `cluster-epicurve-link`,
 * and `cold-chain-custody` suites.
 */
export const ChosenClassroomClusterColdChainFixtures = {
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
  /** Validates graphic typography overrides for all four graphic roles. */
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
    return _renderWithTheme(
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
    return _renderWithTheme(source, createElement("svg", null, child));
  },
};
