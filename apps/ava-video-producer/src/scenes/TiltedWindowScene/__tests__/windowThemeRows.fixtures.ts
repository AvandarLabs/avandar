/* Themes a tilted window has to hold under, as sources to draw with. */
import {
  makeStockTextExtremes,
  STOCK_THEME_EXTREMES,
} from "../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { BUILT_IN_THEME_IDS, makeSource } from "./windowFilm.fixtures";
import type { VideoThemeSource } from "../../../videoTheme/videoTheme.types";

type Row = Readonly<{ name: string; source: VideoThemeSource }>;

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
): Readonly<Record<string, unknown>> {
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
export const TYPE_ROWS: readonly Row[] = [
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
/** The built-in themes, the shared extremes, and extremes of these scenes. */
export const THEME_ROWS: readonly Row[] = [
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
];
