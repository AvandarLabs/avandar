/**
 * Shared theme, film, and HTTP fixtures for themed text-fit integration tests.
 */
import { request as sendRequest } from "node:http";
import { DECISION_FORK_DEFAULT_INPUT } from "../../../stock/presets/DecisionFork/DecisionFork.fixtures";
import { makeVideoThemeLibraryFromDocuments } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  VideoThemeSnapshots,
  type VideoThemeSnapshot,
} from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { VideoThemeDocument } from "../../../videoTheme/videoTheme.types";
import type { Film } from "../../showcase.types";

/** Shared font weight scale used by curated test theme fixtures. */
export const TEST_FONT_WEIGHTS = {
  regular: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
};

function _makePrimaryRole(
  options: Readonly<{
    weight: "regular" | "medium" | "semibold";
    size: number;
  }>,
) {
  return {
    family: "$atomic.fontFamily.primary",
    weight: `$atomic.fontWeight.${options.weight}`,
    size: options.size,
  };
}

/** Builds a curated test theme with configurable choice and data sizes. */
export function makeChoiceTestTheme(size: number): VideoThemeSnapshot {
  const document: VideoThemeDocument = {
    schemaVersion: 1,
    id: `studio-choice-${size}`,
    label: `Studio Choice ${size}`,
    extends: "classic",
    other: {
      video: {
        atomic: {
          fontFamily: { primary: "figtreeStudio", code: "inter" },
          fontWeight: TEST_FONT_WEIGHTS,
        },
        semantic: {
          text: {
            graphic: {
              question: _makePrimaryRole({ weight: "semibold", size: 16 }),
              choice: _makePrimaryRole({ weight: "medium", size }),
              secondary: _makePrimaryRole({ weight: "regular", size: 12 }),
              data: _makePrimaryRole({ weight: "regular", size }),
            },
            stage: {
              caption: _makePrimaryRole({ weight: "medium", size: 36 }),
            },
          },
        },
      },
    },
  };
  return VideoThemeSnapshots.fromLibrary({
    library: makeVideoThemeLibraryFromDocuments([document]),
    themeId: document.id,
  });
}

/** Builds a registration theme whose outer semantic accent is transparent. */
export function makeTransparentAccentTestTheme(): VideoThemeSnapshot {
  const document: VideoThemeDocument = {
    schemaVersion: 1,
    id: "transparent-accent",
    label: "Transparent Accent",
    extends: "classic",
    other: {
      video: {
        atomic: {
          fontFamily: { primary: "figtreeStudio", code: "inter" },
          fontWeight: TEST_FONT_WEIGHTS,
          swatch: { accent: "#ff550000" },
        },
        semantic: {
          color: {
            accent: "#ff550000",
            line: "#00000000",
            positive: "#00000000",
            inactive: "#00000000",
          },
          text: {
            graphic: {
              data: {
                family: "$atomic.fontFamily.primary",
                weight: "$atomic.fontWeight.regular",
                size: 12,
              },
            },
          },
        },
      },
    },
  };
  return VideoThemeSnapshots.fromLibrary({
    library: makeVideoThemeLibraryFromDocuments([document]),
    themeId: "transparent-accent",
  });
}

/** Builds an overflowing standalone `decision-fork` stock film. */
export function makeOverflowingDecisionForkFilm(): Film {
  return {
    id: "stock-decision-fork",
    kind: "stock",
    preset: "decision-fork",
    schemaVersion: 1,
    input: {
      ...DECISION_FORK_DEFAULT_INPUT,
      branches: [
        {
          id: "rough",
          condition: "OverflowingConditionWord",
          outcome: "Idea notebook",
        },
        ...DECISION_FORK_DEFAULT_INPUT.branches.slice(1),
      ],
    },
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
              fontWeight: TEST_FONT_WEIGHTS,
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
