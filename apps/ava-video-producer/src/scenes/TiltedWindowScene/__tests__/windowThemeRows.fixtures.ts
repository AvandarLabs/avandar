/* Themes a tilted window has to hold under, as sources to draw with. */
import {
  makeStockTextExtremes,
  STOCK_THEME_EXTREMES,
} from "../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { BUILT_IN_THEME_IDS, makeSource } from "./windowFilm.fixtures";
import type { VideoThemeSource } from "../../../videoTheme/videoTheme.types";

type Row = { name: string; source: VideoThemeSource };

const STAGE_ROLES = ["windowHeadline", "windowSubtitle", "sceneBody"] as const;
/** Falls below its start, then runs past its end. */
const ANTICIPATING = [0.25, -1, 0.75, 2];

function _makeRow({
  name,
  semantic,
  xl,
}: Readonly<{
  name: string;
  semantic?: Readonly<Record<string, unknown>>;
  xl?: number;
}>): Row {
  return {
    name,
    source: makeSource({
      semantic,
      patches: xl === undefined ? [] : [{ fontSizes: { xl: `${xl}px` } }],
    }),
  };
}

function _makeStageText(
  patch: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  return {
    text: {
      stage: Object.fromEntries(
        STAGE_ROLES.map((role) => {
          return [role, patch];
        }),
      ),
    },
  };
}

/** Letters set wide apart, and rows set close or far apart. */
export const TYPE_ROWS: ReadonlyArray<Readonly<Row>> = [
  ...[0.125, 0.24, 0.4].map((letterSpacing) => {
    return _makeRow({
      name: `letters-${letterSpacing}em`,
      semantic: _makeStageText({ letterSpacing }),
    });
  }),
  _makeRow({
    name: "letters-0.4em-at-96",
    semantic: _makeStageText({ letterSpacing: 0.4 }),
    xl: 96,
  }),
  ...[0.8, 2.4, 3.5].map((lineHeight) => {
    return _makeRow({
      name: `line-height-${lineHeight}`,
      semantic: _makeStageText({ lineHeight }),
    });
  }),
];

/** White or see-through where a built-in theme has a color that stands out. */
export const COLOR_ROWS: ReadonlyArray<Readonly<Row>> = [
  _makeRow({
    name: "light-surface",
    semantic: { color: { surface: "#eef2f5" } },
  }),
  _makeRow({
    name: "white-cards-and-muted-text",
    semantic: {
      color: {
        surface: "#ffffff",
        textMuted: { onDark: "#ffffff", onLight: "#ffffff" },
        scene: { card: "#ffffff", mutedForeground: "#ffffff" },
      },
    },
  }),
  _makeRow({
    name: "white-field-and-muted-text",
    semantic: {
      color: {
        scene: {
          ground: "#ffffff",
          foreground: "#0f172a",
          mutedForeground: "#ffffff",
        },
      },
    },
  }),
  _makeRow({
    name: "white-accent",
    semantic: { color: { accent: "#ffffff", scene: { brand: "#ffffff" } } },
  }),
  _makeRow({
    name: "clear-accent-and-inactive",
    semantic: {
      color: {
        accent: "#ffffff40",
        inactive: "#ffffff00",
        scene: { brand: "#ffffff40" },
      },
    },
  }),
];

/** A tempo no theme editor offers: every duration ends in infinity. */
export const STOPPED_ROW: Readonly<Row> = _makeRow({
  name: "tempo-0-without-stagger",
  semantic: { motion: { tempo: 0, staggerScale: 0 } },
});

/** The built-in themes, the shared extremes, and extremes of these scenes. */
export const THEME_ROWS: ReadonlyArray<Readonly<Row>> = [
  ...BUILT_IN_THEME_IDS.map((themeId) => {
    return { name: themeId, source: makeSource({ themeId }) };
  }),
  ...[
    ...STOCK_THEME_EXTREMES,
    ...makeStockTextExtremes({ fontSizeSteps: ["xl"] }),
  ].map(({ name, themeId, patches }) => {
    return { name, source: makeSource({ themeId, patches }) };
  }),
  ...["travel", "entrance", "depart", "rise", "dissolve"].map((step) => {
    return _makeRow({
      name: `anticipating-${step}`,
      semantic: { motion: { [step]: { easing: ANTICIPATING } } },
    });
  }),
  _makeRow({
    name: "heaviest-lines",
    semantic: { stroke: { default: 12, scale: 3 } },
  }),
  ...TYPE_ROWS,
  ...COLOR_ROWS,
];
