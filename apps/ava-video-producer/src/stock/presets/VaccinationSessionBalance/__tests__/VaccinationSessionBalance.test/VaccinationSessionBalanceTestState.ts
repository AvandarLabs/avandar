import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { BUILT_IN_VIDEO_THEMES } from "../../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../../../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { VaccinationSessionBalance } from "../../VaccinationSessionBalance";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../../VaccinationSessionBalance.fixtures";
import {
  inputSchema,
  type Input,
} from "../../VaccinationSessionBalance.schema";
import type { PresetAssertions } from "../../../../../../tests/helpers/registerStockPresetAssertions";
import type { VideoThemeSource } from "../../../../../videoTheme/videoTheme.types";

const BUILT_IN_SOURCES: Record<string, VideoThemeSource> = Object.fromEntries(
  ["classic", "figtree-studio", "inter-studio"].map((themeId) => {
    const snapshot = VideoThemeSnapshots.fromLibrary({
      library: BUILT_IN_VIDEO_THEMES,
      themeId,
    });
    return [
      themeId,
      VideoThemeSnapshots.toSource({
        snapshot,
        overrideIds: ["vaccination-session-balance"],
      }),
    ];
  }),
);

const THEME_SOURCES: Record<string, VideoThemeSource> = {
  ...BUILT_IN_SOURCES,
  // The slowest tempo, a curve that overshoots and the heaviest lines a
  // theme may ask for, so every authored margin is under pressure at once.
  "slow-heavy-overshoot": getScopedVideoThemeSource({
    outer: BUILT_IN_SOURCES.classic,
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                motion: {
                  tempo: 0.8,
                  staggerScale: 3,
                  travel: { easing: [0.34, 1.56, 0.64, 1] },
                  entrance: { easing: [0.34, 1.56, 0.64, 1] },
                },
                stroke: { scale: 3 },
              },
            },
          },
        },
      ],
    },
  }),
};

/** Draws one frame, under Classic unless another theme is named. */
function _render({
  frame,
  input = DEFAULT_INPUT,
  themeId,
}: Readonly<{ frame: number; input?: Input; themeId?: string }>) {
  const graphic = createElement(VaccinationSessionBalance, {
    frame,
    input,
    accent: "#65d6ad",
    id: "semantic",
  });
  return renderToStaticMarkup(
    themeId === undefined
      ? graphic
      : createElement(VideoThemeProvider, {
          source: THEME_SOURCES[themeId],
          element: "none",
          children: graphic,
        }),
  );
}

/** The color a theme gives a recorded loss. */
function _getHighlight(themeId = "classic"): string {
  return makeResolvedVideoThemeFromSource(THEME_SOURCES[themeId]).semantic.color
    .highlight;
}

const textLayoutOptions = {
  inputSchema,
  fixtures,
  render: _render,
  excludedTextFields: ["id", "recipientId", "outcome"],
  getVisibleTexts: ({ input }: Readonly<{ input: Input }>) => {
    return [
      input.sceneLabel,
      input.copy.opening,
      input.copy.administered,
      input.copy.remaining,
      input.copy.discarded,
      ...input.recipients.map(prop("label")),
      ...(input.showEquation ? [input.copy.unit] : []),
      ...(input.showPeopleTotal ? [input.copy.people] : []),
    ];
  },
} satisfies Pick<
  PresetAssertions<Input>,
  | "inputSchema"
  | "fixtures"
  | "render"
  | "excludedTextFields"
  | "getVisibleTexts"
>;

/** Inputs consumed by the corresponding rendered assertions. */

type TextBox = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

function _getRecipientLabelBounds(markup: string): TextBox[] {
  return Array.from(
    markup.matchAll(/<text aria-label="界{18}"([^>]*)>(.*?)<\/text>/g),
  ).flatMap(([, attributes, contents]) => {
    const size = Number(attributes.match(/font-size="([^"]+)"/)?.[1]);
    let baseline = Number(attributes.match(/ y="([^"]+)"/)?.[1]);
    assert.equal(size, 12);
    assert.match(attributes, / text-anchor="middle"/);
    const lines = Array.from(
      contents.matchAll(/<tspan([^>]*)>(.*?)<\/tspan>/g),
    );
    assert.equal(
      lines
        .map(([, , text]) => {
          return text;
        })
        .join(""),
      "界".repeat(18),
    );
    return lines.map(([, span, text]) => {
      baseline += Number(span.match(/dy="([^"]+)"/)?.[1]);
      const center = Number(span.match(/x="([^"]+)"/)?.[1]);
      const halfWidth = (Array.from(text).length * size * 1.25) / 2;
      return {
        left: center - halfWidth,
        right: center + halfWidth,
        top: baseline - size,
        bottom: baseline + size * 0.3,
      };
    });
  });
}
/** Shared authored fixtures and renderers for this preset's assertions. */
export const VaccinationSessionBalanceTestState = {
  /** Render used by the vaccination session balance test assertions. */
  render: _render,
  /** Theme color reserved for recorded loss. */
  getHighlight: _getHighlight,
  /**
   * Text layout options used by the vaccination session balance test
   * assertions.
   */
  textLayoutOptions,
  /** Returns recipient label bounds. */
  getRecipientLabelBounds: _getRecipientLabelBounds,
};
