/** Shared film, storyboard, and HTTP fixtures for themed text-fit tests. */
import { request as sendRequest } from "node:http";
import { DECISION_FORK_DEFAULT_INPUT } from "../../../stock/presets/DecisionFork/DecisionFork.fixtures";
import { stockContracts } from "../../../stock/registry/stockContracts";
import { makeChoiceTestTheme } from "./filmTextFit.themeFixtures";
import type { ThemeStore } from "../../../../scripts/showcase/createThemeStore/createThemeStore.types";
import type { Storyboard } from "../../../storyboard/schema/schema";
import type { VideoThemePatch } from "../../../videoTheme/videoTheme.types";
import type { VideoThemeSnapshot } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { Film } from "../../showcase.types";

const ANCHOR = { x: 40, y: 40, width: 320, height: 200 };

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

/** Decision-fork input with an unwrappable condition word for tests. */
export const OVERFLOW_FORK_INPUT = {
  ...DECISION_FORK_DEFAULT_INPUT,
  /** Branches whose first condition is one word too long to wrap. */
  branches: [
    {
      id: "rough",
      condition: "OverflowingConditionWord",
      outcome: "Idea notebook",
    },
    ...DECISION_FORK_DEFAULT_INPUT.branches.slice(1),
  ],
};

/** Builds a mixed storyboard fixture containing one nested stock shot. */
export function makeMixedStoryboardPlan(): Storyboard {
  return {
    version: 1,
    id: "mixed-preflight-fixture",
    title: "Mixed Preflight Fixture",
    description: "Valid transport fields with one nested decision-fork shot.",
    sourceNotes: ["Synthetic mixed fixture for themed text preflight."],
    purpose: "standalone",
    fps: 30,
    width: 1600,
    height: 1000,
    delivery: { width: 1536, height: 960 },
    captions: true,
    shots: [
      {
        id: "shot-fork",
        scene: "stock",
        durationInFrames: 180,
        transitionInFrames: 0,
        props: {
          preset: "decision-fork",
          schemaVersion: 1,
          input: OVERFLOW_FORK_INPUT,
        },
      },
    ],
    narration: [
      {
        id: "cue-1",
        shotId: "shot-fork",
        startFrame: 10,
        endFrame: 120,
        text: "A concise narration line that fits cleanly in the themed caption band.",
      },
    ],
    soundEffects: [],
  };
}

/** Wraps a storyboard plan and theme snapshot as a showcase `Film`. */
export function makeMixedStoryboardFilm(
  options: Readonly<{ plan: Storyboard; theme: VideoThemeSnapshot }>,
): Film {
  const { plan, theme } = options;
  return {
    id: plan.id,
    kind: "storyboard",
    source: "apps/ava-video-producer/storyboards/mixed-preflight-fixture.json",
    frames: 180,
    fps: 30,
    width: plan.width,
    height: plan.height,
    delivery: plan.delivery,
    loop: false,
    showCaptions: true,
    plan,
    theme,
  };
}

/** Builds an overflowing standalone `decision-fork` stock film. */
export function makeOverflowingDecisionForkFilm(): Film {
  return {
    id: "stock-decision-fork",
    kind: "stock",
    preset: "decision-fork",
    schemaVersion: 1,
    input: OVERFLOW_FORK_INPUT,
    source: "apps/ava-video-producer/src/stock/StockGraphic/StockGraphic.tsx",
    frames: 180,
    fps: 30,
    width: 1280,
    height: 800,
    delivery: { width: 1280, height: 800 },
    loop: true,
    showCaptions: false,
    theme: makeChoiceTestTheme(28),
  };
}

/** Builds a typed stub theme store for HTTP tests that never touch themes. */
export function makeStubThemeStore(): ThemeStore {
  const reject = async (): Promise<never> => {
    throw new Error("Stub theme store should not be called");
  };
  return {
    list: async () => {
      return [];
    },
    read: reject,
    create: reject,
    save: reject,
  };
}

/** Sends a local JSON POST request with matching host and origin headers. */
export function sendLocalJsonPost(
  options: Readonly<{ port: number; pathname: string; body: string }>,
): Promise<{ status: number; body: string }> {
  const host = `localhost:${options.port}`;
  return new Promise((resolve, reject) => {
    const outgoing = sendRequest(
      {
        host: "127.0.0.1",
        port: options.port,
        path: options.pathname,
        method: "POST",
        headers: { host, origin: `http://${host}` },
      },
      (incoming) => {
        let body = "";
        incoming.setEncoding("utf8");
        incoming.on("data", (chunk: string) => {
          body += chunk;
        });
        incoming.on("end", () => {
          resolve({ status: incoming.statusCode ?? 0, body });
        });
      },
    );
    outgoing.on("error", reject);
    outgoing.end(options.body);
  });
}

/** Overflowing draft export payload targeting `stock-decision-fork`. */
export const OVERFLOW_EXPORT_BODY: string = JSON.stringify({
  id: "stock-decision-fork",
  options: {
    theme: {
      id: "classic",
      patch: {
        other: {
          video: {
            atomic: {
              fontFamily: { primary: "figtreeStudio", code: "inter" },
              fontWeight: {
                regular: 400,
                medium: 500,
                semibold: 600,
                bold: 700,
              },
            },
            semantic: {
              text: {
                graphic: {
                  choice: {
                    family: "$atomic.fontFamily.primary",
                    weight: "$atomic.fontWeight.medium",
                    size: "$fontSizes.8xl",
                    color: "$color.text",
                  },
                },
              },
            },
          },
        },
      },
    },
  },
});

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
          fontWeight: { regular: 400, medium: 500, semibold: 600, bold: 700 },
          ...(options.fontFamily ? { fontFamily: options.fontFamily } : {}),
        },
        ...(options.graphic
          ? { semantic: { text: { graphic: options.graphic } } }
          : {}),
      },
    },
  };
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
