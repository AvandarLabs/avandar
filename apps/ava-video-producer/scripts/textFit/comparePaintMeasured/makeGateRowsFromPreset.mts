import { createHash } from "node:crypto";
import { GateRuntime } from "./GateRuntime.mts";
import { makeGateInputsFromPreset } from "./makeGateInputsFromPreset.mts";
import type {
  StockPresetId,
  StockRequest,
} from "../../../src/stock/contracts/StockContract.types";
import type { GateInput, GateRow } from "./comparePaintMeasured.types.mts";

/** A theme patch that makes text larger, taller or wider than authored. */
type ThemeStress = { stressId: string; patch: unknown };

type DrawOptions = {
  preset: StockPresetId;
  input: unknown;
  source: unknown;
  frames: readonly number[];
};

type RowOptions = {
  preset: StockPresetId;
  themeId: string;
  stressId: string;
  snapshot: unknown;
  source: unknown;
  gateInput: GateInput;
};

type ThemeRowsOptions = {
  preset: StockPresetId;
  themeId: string;
  stress: Readonly<ThemeStress> | undefined;
  inputs: readonly GateInput[];
};

/** The stress id of a row evaluated under its theme as authored. */
export const NO_STRESS = "";

const ALL_FRAMES = Array.from({ length: 180 }, (_unused, index) => {
  return index;
});
const SAMPLED_FRAMES = [
  0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170,
  179,
];
const POSITION_FRAMES = [0, 30, 60, 90, 120, 150, 179];
const LARGE_TYPE_SCALE = 1.5;
const TALL_LINE_HEIGHT = 3;
const WIDE_LETTER_SPACING = 2;
const TEXT_ELEMENT = /<(text|tspan)\b([^>]*)>([^<]*)/gu;
const GROUP_TRANSFORM = /<g\b[^>]*\btransform="([^"]*)"/gu;
const POSITION_ATTRIBUTES = [
  "x",
  "y",
  "dx",
  "dy",
  "text-anchor",
  "font-size",
  "transform",
];

function _buildHash(text: string): string {
  return createHash("sha1").update(text).digest("hex").slice(0, 12);
}

/** Where every text element sits in one frame, as one comparable string. */
function _buildTextPositions(markup: string): string {
  const texts = [...markup.matchAll(TEXT_ELEMENT)].map((match) => {
    const attributes = POSITION_ATTRIBUTES.map((name) => {
      const attributeMatch = match[2].match(
        new RegExp(`\\b${name}="([^"]*)"`, "u"),
      );
      return attributeMatch?.[1] ?? "";
    });
    return [match[1], ...attributes, match[3]].join("|");
  });
  const groups = [...markup.matchAll(GROUP_TRANSFORM)].map((match) => {
    return match[1];
  });
  return _buildHash([...texts, groups.join(";")].join("\n"));
}

/** Draws the frames in order and stops at the first one that throws. */
function _drawFrames({ preset, input, source, frames }: Readonly<DrawOptions>) {
  const markups: string[] = [];
  const hasDrawnAll = frames.every((frame) => {
    try {
      markups.push(
        GateRuntime.renderToStaticMarkup(
          GateRuntime.createElement(GateRuntime.VideoThemeProvider, {
            source,
            element: "none",
            children: GateRuntime.createElement(GateRuntime.StockGraphic, {
              preset,
              input,
              frame,
              schemaVersion: 1,
            }),
          }),
        ),
      );
      return true;
    } catch {
      return false;
    }
  });
  return { markups, hasDrawThrown: !hasDrawnAll };
}

function _makeRolePatch(roleStyle: Readonly<Record<string, number>>) {
  const roles = Object.keys(
    GateRuntime.classicTheme.other.video.semantic.text.graphic,
  );
  const graphic = Object.fromEntries(
    roles.map((role) => {
      return [role, roleStyle];
    }),
  );
  return { other: { video: { semantic: { text: { graphic } } } } };
}

/** Every font size step of the classic scale, enlarged by one factor. */
function _makeLargeTypePatch() {
  const fontSizes = Object.fromEntries(
    Object.entries(
      GateRuntime.classicTheme.fontSizes as Record<string, string>,
    ).map(([step, size]) => {
      const pixels = Number.parseFloat(size) * LARGE_TYPE_SCALE;
      return [step, `${Math.round(pixels)}px`];
    }),
  );
  return { fontSizes };
}

const THEME_STRESSES: readonly ThemeStress[] = [
  {
    stressId: "tall-lines",
    patch: _makeRolePatch({ lineHeight: TALL_LINE_HEIGHT }),
  },
  {
    stressId: "wide-tracking",
    patch: _makeRolePatch({ letterSpacing: WIDE_LETTER_SPACING }),
  },
  { stressId: "large-type", patch: _makeLargeTypePatch() },
];

function _getFramesForRow(options: Readonly<RowOptions>): readonly number[] {
  if (!options.gateInput.isShipped || options.stressId !== NO_STRESS) {
    return SAMPLED_FRAMES;
  }
  return options.themeId === "classic" ? ALL_FRAMES : POSITION_FRAMES;
}

/** The fit report for a row. An input whose report throws counts as invalid. */
function _getReport(options: Readonly<RowOptions>) {
  const { preset, snapshot, gateInput } = options;
  const request = { preset, schemaVersion: 1, input: gateInput.input };
  try {
    return GateRuntime.getStockRequestTextFitReport({
      request: request as StockRequest,
      theme: snapshot,
      item: preset,
      overrideIds: [preset],
    });
  } catch {
    return {
      ok: false,
      issues: [{ slotId: "input", reason: "invalid-input" }],
    };
  }
}

function _getRow(options: Readonly<RowOptions>): GateRow {
  const { preset, themeId, stressId, source, gateInput } = options;
  const isStressed = stressId !== NO_STRESS;
  const themeKey = isStressed ? `${themeId}+${stressId}` : themeId;
  const report = _getReport(options);
  const issues: string[] = report.issues.map(
    (issue: { slotId: string; reason: string }) => {
      return `${issue.slotId.replace(/^stock:[^:]+::/u, "")}|${issue.reason}`;
    },
  );
  const frameDrawing = _drawFrames({
    preset,
    input: gateInput.input,
    source,
    frames: _getFramesForRow(options),
  });
  const isClassic = themeId === "classic";
  return {
    key: `${themeKey}|${gateInput.inputId}`,
    themeId,
    stressId,
    inputId: gateInput.inputId,
    isShipped: gateInput.isShipped,
    isInvalid: issues.some((issue) => {
      return issue.endsWith("|invalid-input");
    }),
    isOk: report.ok,
    issues: [...new Set(issues)].sort(),
    hasDrawThrown: frameDrawing.hasDrawThrown,
    frameHashes:
      gateInput.isShipped && isClassic && !isStressed
        ? frameDrawing.markups.map(_buildHash)
        : [],
    textPositions:
      gateInput.isShipped && !isClassic && !isStressed
        ? frameDrawing.markups.map(_buildTextPositions)
        : [],
  };
}

/** Rows for one theme, plain or under one stress patch. */
function _getThemeRows(options: Readonly<ThemeRowsOptions>): GateRow[] {
  const { preset, themeId, stress, inputs } = options;
  const snapshot = GateRuntime.VideoThemeSnapshots.fromLibrary({
    library: GateRuntime.builtInVideoThemes,
    themeId,
    ...(stress ? { patches: [stress.patch] } : {}),
  });
  const source = GateRuntime.VideoThemeSnapshots.toSource({
    snapshot,
    overrideIds: [preset],
  });
  return inputs.map((gateInput) => {
    return _getRow({
      preset,
      themeId,
      stressId: stress?.stressId ?? NO_STRESS,
      snapshot,
      source,
      gateInput,
    });
  });
}

/**
 * Every gate row for one preset: each input under the classic,
 * figtree-studio and inter-studio themes as authored, plus the default input
 * under each stressed copy of those themes. A row records the fit verdict,
 * whether drawing throws, the classic markup hash of each frame and where
 * text sits under the curated themes. Called by the `comparePaintMeasured`
 * script, which records the rows as the preset's baseline or compares them
 * with it.
 */
export function makeGateRowsFromPreset(preset: StockPresetId): GateRow[] {
  const inputs = makeGateInputsFromPreset(preset);
  const defaultInput = inputs.slice(0, 1);
  return ["classic", "figtree-studio", "inter-studio"].flatMap((themeId) => {
    return [
      ..._getThemeRows({ preset, themeId, stress: undefined, inputs }),
      ...THEME_STRESSES.flatMap((stress) => {
        return _getThemeRows({
          preset,
          themeId,
          stress,
          inputs: defaultInput,
        });
      }),
    ];
  });
}
