import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import { createElement, type ReactElement } from "react";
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
import type {
  VideoThemePatch,
  VideoThemeSource,
} from "../../../../../videoTheme/videoTheme.types";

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

/** Classic with one patch of its semantic video tokens. */
function _makeClassicVariant(
  semantic: Readonly<Record<string, unknown>>,
): VideoThemeSource {
  return _makePatchedClassic({ other: { video: { semantic } } });
}

function _makePatchedTheme({
  themeId,
  patch,
}: Readonly<{ themeId: string; patch: VideoThemePatch }>): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: BUILT_IN_SOURCES[themeId],
    inner: { patches: [patch] },
  });
}

function _makePatchedClassic(patch: VideoThemePatch): VideoThemeSource {
  return _makePatchedTheme({ themeId: "classic", patch });
}

const WILDEST_SKETCH = { roughness: 3, bowing: 10, seed: 5, randomness: 10 };

/** The rough profile with another seed for its wobble. */
function _makeRoughLines(seed: number): VideoThemeSource {
  const profile = { roughness: 3, bowing: 1, seed, randomness: 3 };
  return _makeClassicVariant({ sketch: { shape: profile, box: profile } });
}

/** Figure sizes and data line heights across the Classic controls. */
export const TOTAL_SWEEP = {
  /** Figure type-scale boundaries and sizes near a wrapping transition. */
  sizes: [8, 28, 36, 39.5, 40, 41, 44, 45, 46, 50, 96, 160],
  /** Theme leading from tight spacing through direct role overrides. */
  lineHeights: [0.8, 1.2, 1.3, 1.6, 1.8, 2, 2.2, 2.4, 3.5],
};

const THEME_SOURCES: Record<string, VideoThemeSource> = {
  ...BUILT_IN_SOURCES,
  // The slowest tempo, a curve that overshoots and the heaviest lines a
  // theme may ask for, so every authored margin is under pressure at once.
  "slow-heavy-overshoot": _makeClassicVariant({
    motion: {
      tempo: 0.8,
      staggerScale: 3,
      travel: { easing: [0.34, 1.56, 0.64, 1] },
      entrance: { easing: [0.34, 1.56, 0.64, 1] },
    },
    stroke: { scale: 3 },
  }),
  // The roughest hand-drawn lines a theme can name.
  "rough-lines": _makeClassicVariant({
    sketch: {
      shape: "$sketch.profile.rough",
      box: "$sketch.profile.rough",
    },
  }),
  // The largest wobble a custom profile may hold, in the heaviest lines.
  "wildest-lines": _makeClassicVariant({
    sketch: { shape: WILDEST_SKETCH, box: WILDEST_SKETCH },
    stroke: { scale: 3 },
  }),
  // The lowest seed, and one that rounds down to it.
  "seed-zero-lines": _makeRoughLines(0),
  "seed-half-lines": _makeRoughLines(0.5),
  // A travel curve that runs forward, back and forward again.
  "reversing-travel": _makeClassicVariant({
    motion: { travel: { easing: [0.25, 2, 0.75, -1] } },
  }),
  "together-stagger": _makeClassicVariant({ motion: { staggerScale: 0 } }),
  "wide-stagger": _makeClassicVariant({ motion: { staggerScale: 3 } }),
  // Classic with the totals' type step at each size.
  ...Object.fromEntries(
    [8, 36, 40, 45, 96, 160].map((size) => {
      return [
        `figures-${size}`,
        _makePatchedClassic({ fontSizes: { "28": `${size}px` } }),
      ];
    }),
  ),
  ...Object.fromEntries(
    TOTAL_SWEEP.sizes.flatMap((size) => {
      return TOTAL_SWEEP.lineHeights.map((lineHeight) => {
        return [
          `figures-${size}-line-height-${lineHeight}`,
          _makePatchedClassic({
            fontSizes: { "28": `${size}px` },
            other: {
              video: {
                semantic: { text: { graphic: { data: { lineHeight } } } },
              },
            },
          }),
        ];
      });
    }),
  ),
  // Digits shorter than Arial's, and an equation narrower than Arial's.
  "courier-figures-50": _makePatchedClassic({
    fontSizes: { "28": "50px" },
    other: {
      video: {
        semantic: {
          text: { graphic: { data: { family: "$atomic.fontFamily.courier" } } },
        },
      },
    },
  }),
  "figtree-figures-46": _makePatchedTheme({
    themeId: "figtree-studio",
    patch: { fontSizes: { "28": "46px" } },
  }),
};

type RenderOptions = { frame: number; input?: Input; themeId?: string };

/** One frame's element, under Classic unless another theme is named. */
function _makeElement({
  frame,
  input = DEFAULT_INPUT,
  themeId,
}: Readonly<RenderOptions>): ReactElement {
  const graphic = createElement(VaccinationSessionBalance, {
    frame,
    input,
    accent: "#65d6ad",
    id: "semantic",
  });
  return themeId === undefined
    ? graphic
    : createElement(VideoThemeProvider, {
        source: THEME_SOURCES[themeId],
        element: "none",
        children: graphic,
      });
}

/** Draws one frame on its own, with no component state behind it. */
function _render(options: Readonly<RenderOptions>): string {
  return renderToStaticMarkup(_makeElement(options));
}

/** The colors a theme gives a container and a recorded loss. */
function _getColors(themeId = "classic"): { line: string; highlight: string } {
  const { line, highlight } = makeResolvedVideoThemeFromSource(
    THEME_SOURCES[themeId],
  ).semantic.color;
  return { line, highlight };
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
  /** One frame's element, for a tree the test mounts itself. */
  makeElement: _makeElement,
  /** Theme colors of a container and of a recorded loss. */
  getColors: _getColors,
  /**
   * Text layout options used by the vaccination session balance test
   * assertions.
   */
  textLayoutOptions,
  /** Returns recipient label bounds. */
  getRecipientLabelBounds: _getRecipientLabelBounds,
};
