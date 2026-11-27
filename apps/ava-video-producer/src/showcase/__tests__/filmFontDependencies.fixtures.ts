/**
 * Shared film and theme fixtures for scoped font dependency integration tests.
 */
import { stockContracts } from "../../stock/registry/stockContracts";
import { makeVideoThemeLibraryFromDocuments } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { StockInputByPreset } from "../../stock/contracts/StockContract.types";
import type {
  VideoThemeDocument,
  VideoThemePatch,
} from "../../videoTheme/videoTheme.types";
import type { Film } from "../showcase.types";

const ANCHOR = { x: 40, y: 40, width: 320, height: 200 };
const FONT_WEIGHTS = { regular: 400, medium: 500, semibold: 600, bold: 700 };

const CONTINUITY_SHOT: NonNullable<Film["plan"]>["shots"][number] = {
  id: "shot-continuity",
  scene: "continuity",
  durationInFrames: 240,
  transitionInFrames: 0,
  props: {
    title: "Continuity",
    category: "composite",
    evidence: "Fictional demonstration data",
    cameraMotion: false,
    motionBlur: false,
    annotations: false,
    beats: [
      {
        id: "beat-stock",
        duration: 120,
        title: "Stock Beat",
        subtitle: "Pipeline",
        transition: { kind: "cut", frames: 0 },
        content: {
          kind: "stock",
          request: {
            preset: "data-pipeline",
            schemaVersion: 1,
            input: stockContracts["data-pipeline"].defaultInput,
          },
          settleFrame: 150,
        },
      },
      {
        id: "beat-composite",
        duration: 120,
        title: "Composite Beat",
        subtitle: "Diagram",
        transition: { kind: "cut", frames: 0 },
        content: {
          kind: "composite",
          segment: {
            feature: "explorer",
            mode: "full",
            fromFrame: 0,
            toFrame: 120,
            leadIn: 10,
          },
          diagrams: [
            {
              at: 10,
              label: "Nested diagram",
              overlay: { at: 10, until: 100, target: ANCHOR },
              request: {
                preset: "dot-matrix",
                schemaVersion: 1,
                input: stockContracts["dot-matrix"].defaultInput,
              },
            },
          ],
          cropX: 240,
          signalAt: 10,
          source: ANCHOR,
          effect: "focus",
        },
      },
    ],
  },
};

/** Builds a sparse theme patch for atomic font families and graphic roles. */
export function makeThemePatch(
  options: Readonly<{
    fontFamily?: Record<string, string>;
    graphic?: Record<string, unknown>;
  }>,
): VideoThemePatch {
  return {
    other: {
      video: {
        atomic: {
          fontWeight: FONT_WEIGHTS,
          ...(options.fontFamily ? { fontFamily: options.fontFamily } : {}),
        },
        ...(options.graphic
          ? { semantic: { text: { graphic: options.graphic } } }
          : {}),
      },
    },
  };
}

/** Builds a test theme snapshot with optional per-item overrides. */
export function makeIntegrationSnapshot(
  overrides: VideoThemeDocument["overrides"] = {},
): NonNullable<Film["theme"]> {
  const document: VideoThemeDocument = {
    schemaVersion: 1,
    id: "studio-int",
    label: "Studio Int",
    extends: "classic",
    ...makeThemePatch({
      fontFamily: { primary: "figtreeStudio", code: "inter" },
      graphic: {
        figure: {
          family: "$atomic.fontFamily.primary",
          weight: "$atomic.fontWeight.bold",
        },
      },
    }),
    overrides,
  };
  return VideoThemeSnapshots.fromLibrary({
    library: makeVideoThemeLibraryFromDocuments([document]),
    themeId: "studio-int",
  });
}

type StockFixtureOptions =
  | {
      preset: "dot-matrix";
      input?: StockInputByPreset["dot-matrix"];
      theme?: Film["theme"];
    }
  | {
      preset: "map-cluster-unfold";
      input?: StockInputByPreset["map-cluster-unfold"];
      theme?: Film["theme"];
    };

/** Builds a standalone stock film for a preset and optional theme/input. */
export function makeIntegrationStockFilm(
  options: Readonly<StockFixtureOptions>,
): Film {
  const base = {
    id: `stock-${options.preset}`,
    kind: "stock" as const,
    schemaVersion: 1 as const,
    source: "apps/ava-video-producer/src/stock/StockGraphic/StockGraphic.tsx",
    fps: 30,
    width: 1280,
    height: 800,
    delivery: { width: 1280, height: 800 },
    loop: true,
    showCaptions: false,
    theme: options.theme,
  };
  if (options.preset === "dot-matrix") {
    const contract = stockContracts["dot-matrix"];
    return {
      ...base,
      preset: "dot-matrix",
      input: options.input ?? contract.defaultInput,
      frames: contract.loopFrames,
    };
  }
  const contract = stockContracts["map-cluster-unfold"];
  return {
    ...base,
    preset: "map-cluster-unfold",
    input: options.input ?? contract.defaultInput,
    frames: contract.loopFrames,
  };
}

/** Builds a MotionLab film with an optional theme snapshot. */
export function makeMotionLabFilm(theme?: Film["theme"]): Film {
  return {
    id: "motion-lab",
    kind: "motion-lab",
    source: "apps/ava-video-producer/src/compositions/MotionLab/MotionLab.tsx",
    frames: 240,
    fps: 30,
    width: 1600,
    height: 1000,
    delivery: { width: 1536, height: 960 },
    loop: true,
    showCaptions: false,
    theme,
  };
}

/** Builds a Motion Atlas helper preview film with an optional theme. */
export function makeHelperFilm(
  options: Readonly<{ helper?: string; theme?: Film["theme"] }> = {},
): Film {
  const helper = options.helper ?? "curve-out";
  return {
    id: `helper-${helper}`,
    kind: "helper",
    helper,
    assets: [],
    source: "apps/ava-video-producer/src/motion.ts",
    frames: 90,
    fps: 30,
    width: 960,
    height: 600,
    delivery: { width: 960, height: 600 },
    loop: true,
    showCaptions: false,
    theme: options.theme,
  };
}

/** Builds a studio theme override for derived atomic weight tests. */
export function makeDerivedWeightTheme(
  options: Readonly<{
    overrideId: string;
    semiboldWeight: number;
    boldWeight?: number;
  }>,
): NonNullable<Film["theme"]> {
  const primary = "$atomic.fontFamily.primary";
  const code = "$atomic.fontFamily.code";
  const regular = { family: primary, weight: "$atomic.fontWeight.regular" };
  return makeIntegrationSnapshot({
    [options.overrideId]: {
      other: {
        video: {
          atomic: {
            fontFamily: { primary: "figtreeStudio", code: "inter" },
            fontWeight: {
              ...FONT_WEIGHTS,
              semibold: options.semiboldWeight,
              bold: options.boldWeight ?? 700,
            },
          },
          semantic: {
            text: {
              stage: {
                title: { family: primary, weight: "$atomic.fontWeight.bold" },
                kicker: regular,
                appTitle: { family: code, weight: "$atomic.fontWeight.bold" },
                appBody: regular,
                command: { family: code, weight: "$atomic.fontWeight.regular" },
              },
            },
          },
        },
      },
    },
  });
}

/** Builds a continuity film containing nested stock and composite beats. */
export function makeContinuityNestedFilm(theme: Film["theme"]): Film {
  return {
    id: "continuity-nested",
    kind: "storyboard",
    source: "apps/ava-video-producer/storyboards/continuity-nested.json",
    frames: 240,
    fps: 30,
    width: 1600,
    height: 1000,
    delivery: { width: 1536, height: 960 },
    loop: false,
    showCaptions: false,
    theme,
    plan: {
      version: 1,
      id: "continuity-nested",
      title: "Continuity Nested",
      description: "Test continuity storyboard with nested stock scopes.",
      sourceNotes: ["Continuity nested stock storyboard fixture"],
      purpose: "standalone",
      fps: 30,
      width: 1600,
      height: 1000,
      delivery: { width: 1536, height: 960 },
      captions: false,
      shots: [CONTINUITY_SHOT],
      narration: [],
      soundEffects: [],
    },
  };
}
