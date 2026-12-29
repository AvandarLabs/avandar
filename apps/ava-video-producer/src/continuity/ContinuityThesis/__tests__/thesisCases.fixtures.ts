/*
 * Statements and themes at the limits of what an author may write and a theme
 * may set. Import it after the Remotion test hooks and the mark hooks.
 */
import assert from "node:assert/strict";
import { STOCK_THEME_EXTREMES } from "../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { getHeadingInk, readRows } from "./thesisInk.fixtures";
import {
  BUILT_IN_THEME_IDS,
  drawThesisMarkup,
  readStatements,
} from "./thesisStudy.fixtures";
import type { VideoThemePatch } from "../../../videoTheme/videoTheme.types";
import type { ContinuityBeat } from "../../continuitySchema/continuitySchema";
import type { Ink, Row } from "./thesisInk.fixtures";
import type { ThesisContent, ThesisScene } from "./thesisStudy.fixtures";

/** A theme and the patches over it. `name` labels a failure. */
export type Theme = {
  name: string;
  themeId?: string;
  patches: readonly VideoThemePatch[];
};
/** Words of both statements, over the study's own. */
export type Copy = {
  name: string;
  content: Partial<ThesisContent>;
  beat?: Partial<Pick<ContinuityBeat, "title" | "subtitle">>;
};

/** As many characters as a title, a line or a takeaway may have. */
export const LONGEST =
  "Every quarterly report should jump quickly from a big question to a typographically happy page of plainly given figures.";
/** Statements from the study to the most an author may write. */
export const COPIES: ReadonlyArray<Readonly<Copy>> = [
  { name: "the study's words", content: {} },
  { name: "a long takeaway", content: { emphasis: LONGEST } },
  {
    name: "four lines",
    content: {
      lines: [
        "A mission-sized workload.",
        "A different architectural opportunity.",
        "Less unnecessary remote work.",
        "More capability near the team.",
      ],
    },
  },
  {
    name: "the longest words everywhere",
    content: { lines: Array(4).fill(LONGEST), emphasis: LONGEST },
    beat: { title: LONGEST, subtitle: LONGEST },
  },
  {
    name: "one unbroken word",
    content: {
      emphasis: "W".repeat(120),
      lines: ["W".repeat(120), "漢".repeat(120)],
    },
  },
];
const ROLES = ["heading", "subtitle", "thesis", "thesisEmphasis"];
/** The roughest line a theme can name. */
export const WILDEST: Readonly<Record<string, number>> = {
  roughness: 3,
  bowing: 10,
  seed: 5,
  randomness: 10,
};

/** Classic with a patch of its semantic video tokens. */
export function makeTheme({
  name,
  semantic,
}: Readonly<{ name: string; semantic: object }>): Theme {
  return { name, patches: [{ other: { video: { semantic } } }] };
}

/** Every stage text role of a statement with the same fields. */
function _makeTypeTheme({
  name,
  fields,
}: Readonly<{ name: string; fields: object }>): Theme {
  const stage = Object.fromEntries(
    ROLES.map((role) => {
      return [role, fields];
    }),
  );
  return makeTheme({ name, semantic: { text: { stage } } });
}

/** Classic with its title and its statement at other places on the stage. */
export const PLACE_THEMES: ReadonlyArray<Readonly<Theme>> = [
  ...[0, 80, 120, 160].map((top) => {
    return {
      name: `a statement area from ${top}`,
      patches: [
        { components: { Thesis: { defaultProps: { inset: { top } } } } },
      ],
    };
  }),
  ...[0, 160].map((top) => {
    return makeTheme({
      name: `a title at ${top}`,
      semantic: { layout: { stage: { headingInset: { top } } } },
    });
  }),
  ...[0, 60].map((gap) => {
    return {
      name: `a subtitle ${gap} below its title`,
      patches: [{ components: { Subtitle: { defaultProps: { gap } } } }],
    };
  }),
];
/** The built-in themes and the limits a theme may set. */
export const THEMES: ReadonlyArray<Readonly<Theme>> = [
  ...PLACE_THEMES,
  ...BUILT_IN_THEME_IDS.map((themeId) => {
    return { name: themeId, themeId, patches: [] };
  }),
  ...STOCK_THEME_EXTREMES,
  ...[36, 40, 96].map((size) => {
    return _makeTypeTheme({ name: `type at ${size}`, fields: { size } });
  }),
  ...[0.125, 0.24, 0.4].map((letterSpacing) => {
    return _makeTypeTheme({
      name: `letters ${letterSpacing}em apart`,
      fields: { letterSpacing },
    });
  }),
  _makeTypeTheme({
    name: "the largest and widest type",
    fields: { size: 96, letterSpacing: 0.4 },
  }),
  ...[0.8, 3.5].map((lineHeight) => {
    return _makeTypeTheme({
      name: `rows ${lineHeight} high`,
      fields: { lineHeight },
    });
  }),
  _makeTypeTheme({
    name: "typewriter letters",
    fields: { family: "courier" },
  }),
  makeTheme({
    name: "the wildest line",
    semantic: {
      sketch: { annotation: WILDEST },
      stroke: { default: 12, scale: 3 },
    },
  }),
];

/** Both statements of a scene with their lines finished. */
export function readFinished(
  scene: Readonly<ThesisScene>,
): Array<{ title: Ink; rows: Row[] }> {
  return [190, 400].map((frame) => {
    const [statement] = readStatements(drawThesisMarkup({ scene, frame }));
    const rows = readRows({ scene, statement, leads: true });
    assert.ok(rows.length > 2, `f${frame} places ${rows.length} rows`);
    return { title: getHeadingInk({ scene, statement }), rows };
  });
}
