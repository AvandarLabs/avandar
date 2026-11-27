/**
 * Shared film and theme fixtures for scoped font dependency integration tests.
 */
import { stockContracts } from "../../stock/registry/stockContracts";
import { makeVideoThemeLibraryFromDocuments } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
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

/** Builds a standalone stock film for a preset and optional theme/input. */
export function makeIntegrationStockFilm(
  options: Readonly<{
    preset: "dot-matrix" | "map-cluster-unfold";
    input?: unknown;
    theme?: Film["theme"];
  }>,
): Film {
  const contract = stockContracts[options.preset];
  return {
    id: `stock-${options.preset}`,
    kind: "stock",
    preset: options.preset,
    schemaVersion: 1,
    input: options.input ?? contract.defaultInput,
    source: "apps/ava-video-producer/src/stock/StockGraphic/StockGraphic.tsx",
    frames: contract.loopFrames,
    fps: 30,
    width: 1280,
    height: 800,
    delivery: { width: 1280, height: 800 },
    loop: true,
    showCaptions: false,
    theme: options.theme,
  } as Film;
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
      sourceNotes: ["Task 8 test fixture"],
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
