import { prop } from "@avandar/utils";
import { createElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  makeVideoThemeSourceFromStockThemeExtreme,
  STOCK_THEME_EXTREMES,
  type StockThemeExtreme,
} from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { setBoundedCacheEntry } from "../../../../textMetrics/setBoundedCacheEntry/setBoundedCacheEntry";
import { makeResolvedVideoThemeFromSource } from "../../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import {
  makeVideoMotionFromTokens,
  type VideoMotion,
} from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import type {
  ResolvedVideoTheme,
  VideoThemeSource,
} from "../../../../videoTheme/videoTheme.types";
import type { GraphicProps } from "../../../graphics-common/graphicCommon.types";

/** One frame of an input under a named theme, Classic unless named. */
export type StageOptions<Input> = {
  frame: number;
  input: Input;
  themeName?: string;
};

/** Draws one preset under every theme its rules are checked with. */
export type PresetStage<Input> = {
  themeNames: string[];
  /** One frame's element, for a tree a test mounts. */
  makeElement: (options: Readonly<StageOptions<Input>>) => ReactElement;
  /**
   * Draws one frame on its own, or returns it if it has been drawn before. To
   * check that a preset draws a frame the same way twice, render
   * `makeElement` instead.
   */
  draw: (options: Readonly<StageOptions<Input>>) => string;
  getTheme: (themeName: string) => ResolvedVideoTheme;
  getMotion: (themeName: string) => VideoMotion;
};

/** Classic with one patch of its semantic video tokens. */
export function makeClassicTheme({
  name,
  semantic,
}: Readonly<{
  name: string;
  semantic: Readonly<Record<string, unknown>>;
}>): StockThemeExtreme {
  return {
    name,
    themeId: "classic",
    patches: [{ other: { video: { semantic } } }],
  };
}

/** Every line role a theme names, at the widest it allows. */
const WIDEST_LINES = Object.fromEntries(
  [
    "guide",
    "hairline",
    "outline",
    "default",
    "annotation",
    "route",
    "emphasis",
    "heavy",
  ].map((role) => {
    return [role, 12];
  }),
);

const ANTICIPATING = [0.25, -1, 0.75, 2];

const THEMES: readonly StockThemeExtreme[] = [
  ...["classic", "avandar", "figtree-studio", "inter-studio"].map((themeId) => {
    return { name: themeId, themeId, patches: [] };
  }),
  ...STOCK_THEME_EXTREMES,
  makeClassicTheme({
    name: "slowest-everything",
    semantic: {
      motion: {
        tempo: 0.8,
        staggerScale: 3,
        loopFade: { graphic: 30 },
        travel: { easing: [0.25, 2, 0.75, -1] },
      },
    },
  }),
  // Curves that back off before they set out, and swing past their target.
  ...["travel", "entrance", "depart"].map((step) => {
    return makeClassicTheme({
      name: `anticipating-${step}`,
      semantic: { motion: { [step]: { easing: ANTICIPATING } } },
    });
  }),
  // The same on a reveal that is as long as it gets, and one that runs back.
  makeClassicTheme({
    name: "anticipating-reveal",
    semantic: { motion: { reveal: { easing: ANTICIPATING, duration: 60 } } },
  }),
  makeClassicTheme({
    name: "reversing-reveal",
    semantic: {
      motion: { reveal: { easing: [0.25, 2, 0.75, -1], duration: 60 } },
    },
  }),
  makeClassicTheme({
    name: "thickest-lines",
    semantic: { stroke: { ...WIDEST_LINES, scale: 3 } },
  }),
  // Letters as far apart as a theme may set them, in the heaviest lines, in
  // a font without measured glyphs and in one with them. And the closest.
  ...["classic", "inter-studio"].map((themeId) => {
    return {
      name: `widest-tracking-${themeId}`,
      themeId,
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: { graphic: { data: { letterSpacing: 0.4 } } },
                stroke: { scale: 3 },
              },
            },
          },
        },
      ],
    };
  }),
  // The same with lines as far apart as a label has room for.
  makeClassicTheme({
    name: "widest-tracking-tall",
    semantic: {
      text: { graphic: { data: { letterSpacing: 0.4, lineHeight: 3.5 } } },
      stroke: { scale: 3 },
    },
  }),
  makeClassicTheme({
    name: "closest-tracking",
    semantic: { text: { graphic: { data: { letterSpacing: -0.1 } } } },
  }),
  // A quiet color that is brighter than the text it is meant to step behind.
  makeClassicTheme({
    name: "bright-muted",
    semantic: { color: { textMuted: "#ffffff" } },
  }),
];

type ThemeReaders = Pick<PresetStage<never>, "getTheme" | "getMotion"> & {
  getSource: (themeName: string) => VideoThemeSource;
};

/** Finds any of the named themes, as a source, resolved, or its motion. */
function _makeThemeReaders({
  presetId,
  themes,
}: Readonly<{
  presetId: string;
  themes: readonly StockThemeExtreme[];
}>): ThemeReaders {
  const sources = new Map<string, VideoThemeSource>(
    themes.map((extreme) => {
      return [
        extreme.name,
        makeVideoThemeSourceFromStockThemeExtreme({ extreme, presetId }),
      ];
    }),
  );
  const getSource = (themeName: string): VideoThemeSource => {
    const source = sources.get(themeName);
    if (!source) {
      throw new Error(`No theme named ${themeName}`);
    }
    return source;
  };
  const getTheme = (themeName: string): ResolvedVideoTheme => {
    return makeResolvedVideoThemeFromSource(getSource(themeName));
  };
  return {
    getSource,
    getTheme,
    getMotion: (themeName) => {
      return makeVideoMotionFromTokens(getTheme(themeName).semantic.motion);
    },
  };
}

/** Most frames each stage keeps. */
const MAX_DRAWINGS = 1024;

/**
 * Keeps what a stage has drawn. The tests of a preset look at the same frames
 * for one rule after another, and a frame depends on nothing but its input,
 * its number and its theme.
 */
function _keepDrawings<Input>(
  draw: PresetStage<Input>["draw"],
): PresetStage<Input>["draw"] {
  const drawings = new Map<string, string>();
  return (options) => {
    const { input, frame, themeName } = options;
    const key = JSON.stringify([frame, themeName, input]);
    const known = drawings.get(key);
    if (known !== undefined) {
      return known;
    }
    const drawing = draw(options);
    setBoundedCacheEntry({
      cache: drawings,
      key,
      value: drawing,
      maxEntries: MAX_DRAWINGS,
    });
    return drawing;
  };
}

/**
 * A stage for one preset: the built-in themes, the extremes that apply to
 * every preset, and the preset's own, drawn through the real provider with
 * the schema in front. Use it in a preset's tests, for example to check that
 * a cue holds under every theme.
 */
export function makePresetStage<Input>({
  presetId,
  Preset,
  inputSchema,
  themes: ownThemes = [],
}: Readonly<{
  presetId: string;
  Preset: (props: GraphicProps & { input: Input }) => ReactNode;
  inputSchema: { parse: (value: unknown) => Input };
  themes?: readonly StockThemeExtreme[];
}>): PresetStage<Input> {
  const themes = [...THEMES, ...ownThemes];
  const { getSource, ...readers } = _makeThemeReaders({ presetId, themes });
  const makeElement: PresetStage<Input>["makeElement"] = ({
    frame,
    input,
    themeName = "classic",
  }) => {
    return createElement(VideoThemeProvider, {
      source: getSource(themeName),
      element: "none",
      children: createElement(Preset, {
        frame,
        input: inputSchema.parse(input),
        accent: "#51a7ff",
        id: "stage",
      }),
    });
  };
  return {
    themeNames: themes.map(prop("name")),
    makeElement,
    draw: _keepDrawings((options) => {
      return renderToStaticMarkup(
        createElement("svg", {}, makeElement(options)),
      );
    }),
    ...readers,
  };
}

/** Quarter frames from one frame to another, both included. */
export function getQuarterFrames({
  from,
  to,
}: Readonly<{ from: number; to: number }>): number[] {
  return Array.from({ length: (to - from) * 4 + 1 }, (_, index) => {
    return from + index / 4;
  });
}
