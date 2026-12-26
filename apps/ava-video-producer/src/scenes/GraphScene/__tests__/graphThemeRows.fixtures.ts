/* Themes a graph with ringed packets has to hold under. */
import { makeSource } from "../../TiltedWindowScene/__tests__/windowFilm.fixtures";
import { THEME_ROWS } from "../../TiltedWindowScene/__tests__/windowThemeRows.fixtures";
import type { VideoThemeSource } from "../../../videoTheme/videoTheme.types";

type Row = { name: string; source: VideoThemeSource };

const ANTICIPATING = [0.25, -1, 0.75, 2];
const CARD_TITLE_PATCHES = [
  ...[0.8, 2.4, 3.5].map((lineHeight) => {
    return { lineHeight };
  }),
  ...[0.125, 0.4].map((letterSpacing) => {
    return { letterSpacing };
  }),
];

/**
 * The rows every film scene is held to, and rows for what only a graph reads:
 * the words of its cards, its lines, and the curves of its packets and marks.
 */
export const GRAPH_THEME_ROWS: ReadonlyArray<Readonly<Row>> = [
  ...THEME_ROWS,
  ...CARD_TITLE_PATCHES.map((cardTitle) => {
    return {
      name: `card-title ${JSON.stringify(cardTitle)}`,
      source: makeSource({ semantic: { text: { stage: { cardTitle } } } }),
    };
  }),
  ...[
    { name: "heaviest-graph-lines", stroke: { emphasis: 12, scale: 3 } },
    { name: "thinnest-graph-lines", stroke: { emphasis: 1, scale: 0.5 } },
  ].map(({ name, stroke }) => {
    return { name, source: makeSource({ semantic: { stroke } }) };
  }),
  {
    name: "wide-stagger-at-slow-tempo",
    source: makeSource({
      semantic: { motion: { tempo: 0.8, staggerScale: 3 } },
    }),
  },
  {
    name: "late-anticipating-reveal",
    source: makeSource({
      semantic: { motion: { reveal: { easing: ANTICIPATING, duration: 60 } } },
    }),
  },
];
