/**
 * Shared film, storyboard, and HTTP fixtures for themed text-fit tests.
 */
import { request as sendRequest } from "node:http";
import { DECISION_FORK_DEFAULT_INPUT } from "../../../stock/presets/DecisionFork/DecisionFork.fixtures";
import { makeChoiceTestTheme } from "./filmTextFit.themeFixtures";
import type { ThemeStore } from "../../../../scripts/showcase/createThemeStore/createThemeStore.types";
import type { Storyboard } from "../../../storyboard/schema/schema";
import type { VideoThemeSnapshot } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { Film } from "../../showcase.types";

/** Decision-fork input with an unwrappable condition word for tests. */
export const OVERFLOW_FORK_INPUT = {
  ...DECISION_FORK_DEFAULT_INPUT,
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
