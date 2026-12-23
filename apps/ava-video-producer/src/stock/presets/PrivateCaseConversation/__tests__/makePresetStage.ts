import { prop } from "@avandar/utils";
import { createElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  makeVideoThemeSourceFromStockThemeExtreme,
  STOCK_THEME_EXTREMES,
  type StockThemeExtreme,
} from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { makeResolvedVideoThemeFromSource } from "../../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import {
  makeVideoMotionFromTokens,
  type VideoMotion,
} from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import type { VideoThemeSource } from "../../../../videoTheme/videoTheme.types";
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
  /** Draws one frame on its own. */
  draw: (options: Readonly<StageOptions<Input>>) => string;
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
];

/** Finds the source of any of the named themes. */
function _makeSourceFinder({
  presetId,
  themes,
}: Readonly<{ presetId: string; themes: readonly StockThemeExtreme[] }>): (
  themeName: string,
) => VideoThemeSource {
  const sources = new Map<string, VideoThemeSource>(
    themes.map((extreme) => {
      return [
        extreme.name,
        makeVideoThemeSourceFromStockThemeExtreme({ extreme, presetId }),
      ];
    }),
  );
  return (themeName) => {
    const source = sources.get(themeName);
    if (!source) {
      throw new Error(`No theme named ${themeName}`);
    }
    return source;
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
  const getSource = _makeSourceFinder({ presetId, themes });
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
    draw: (options) => {
      return renderToStaticMarkup(
        createElement("svg", {}, makeElement(options)),
      );
    },
    getMotion: (themeName) => {
      const theme = makeResolvedVideoThemeFromSource(getSource(themeName));
      return makeVideoMotionFromTokens(theme.semantic.motion);
    },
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
