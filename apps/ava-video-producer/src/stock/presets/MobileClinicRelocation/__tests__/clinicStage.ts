import { prop } from "@avandar/utils";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  getPaintedInkFromMarkup,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  makeClassicTheme,
  makePresetStage,
  type StageOptions,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { MobileClinicRelocation } from "../MobileClinicRelocation";
import { inputSchema, type Input } from "../MobileClinicRelocation.schema";

const TRANSPARENT = {
  ground: "#0b121940",
  surface: "#101e2840",
  elevated: "#14263240",
};

/** Classic with letters set apart, in shares of the type size. */
const TRACKED_THEMES = [
  { name: "tracking-0.4", themeId: "classic", letterSpacing: 0.4 },
  { name: "tracking--0.1", themeId: "classic", letterSpacing: -0.1 },
  { name: "tracked-studio", themeId: "figtree-studio", letterSpacing: 0.4 },
].map(({ name, themeId, letterSpacing }) => {
  const semantic = { text: { graphic: { data: { letterSpacing } } } };
  return { ...makeClassicTheme({ name, semantic }), themeId };
});

const STAGE = makePresetStage<Input>({
  presetId: "mobile-clinic-relocation",
  Preset: MobileClinicRelocation,
  inputSchema,
  themes: [
    ...makeStockTextExtremes({
      fontSizeSteps: ["3xs", "xs", "xl"],
      textRoles: ["value", "label"],
    }),
    makeClassicTheme({
      name: "transparent-surfaces",
      semantic: { color: TRANSPARENT },
    }),
    makeClassicTheme({
      name: "light-ground",
      semantic: {
        color: { ground: "#ffffff", surface: "#eef2f5", line: "#b8c4cc" },
      },
    }),
    // Past the tempo's own range, where nothing may get out of order.
    makeClassicTheme({
      name: "tempo-0.5",
      semantic: { motion: { tempo: 0.5, staggerScale: 3 } },
    }),
    // A tempo of 0 makes every duration endless, and 0 frames of it nothing
    // a number stands for.
    makeClassicTheme({ name: "tempo-0", semantic: { motion: { tempo: 0 } } }),
    makeClassicTheme({
      name: "tempo-0-together",
      semantic: { motion: { tempo: 0, staggerScale: 0 } },
    }),
    makeClassicTheme({
      name: "tempo-0-at-once",
      semantic: {
        motion: {
          tempo: 0,
          staggerScale: 0,
          reveal: { duration: 0 },
          hero: 0,
          press: 0,
          panel: 0,
        },
      },
    }),
    ...TRACKED_THEMES,
  ],
});

/** The moving clinic under each of its themes. */
export const { themeNames, makeElement, draw, getTheme } = STAGE;

/** The four themes that ship. */
export const BUILT_IN_THEMES = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
];

/** The clinic on one frame. */
export type DrawnClinic = {
  x: number;
  y: number;
  /** How far the awning is out: 0 is folded and 1 is open. */
  awning: number;
};

/** The parts of one drawn frame that the clinic's rules are read from. */
export type ClinicFrame = {
  markup: string;
  ink: Ink[];
  texts: DrawnText[];
  clinic: DrawnClinic;
};

/** Reads where the clinic stands and how far its awning is out. */
export function readClinic(markup: string): DrawnClinic {
  const [, x, y] = markup.match(
    /<g data-clinic="vehicle"[^>]*transform="translate\(([^ ]+) ([^)]+)\)"/,
  )!;
  const [awningTag] = markup.match(/<[^>]*data-awning="clinic"[^>]*>/)!;
  const [, cornerX] = awningTag.match(/ d="M-42 -22 H20 L([^ ]+) /)!;
  return { x: Number(x), y: Number(y), awning: (Number(cornerX) - 20) / 10 };
}

/** Draws one frame and finds everything painted on it. */
export function readFrame(options: Readonly<StageOptions<Input>>): ClinicFrame {
  const markup = draw(options);
  return {
    markup,
    ink: getPaintedInkFromMarkup(markup),
    texts: getDrawnStockPaintFromMarkup(markup).texts,
    clinic: readClinic(markup),
  };
}

/** Where a site stands on the canvas. */
export function getSitePoint({ x, y }: Readonly<{ x: number; y: number }>): {
  x: number;
  y: number;
} {
  return { x: 70 + x * 430, y: 125 + y * 200 };
}

/** The ink around which one `data-*` name stands, with a value if given. */
export function getInkByData({
  ink,
  name,
  value,
}: Readonly<{
  ink: readonly Ink[];
  name: string;
  value?: string;
}>): Ink[] {
  return ink.filter(({ data }) => {
    return name in data && (value === undefined || data[name] === value);
  });
}

/** The strongest opacity of some ink, and 0 without any. */
export function getStrongest(ink: readonly Ink[]): number {
  return Math.max(0, ...ink.map(prop("opacity")));
}

/**
 * The box of the letters one text paints. Fails without that text. Of several
 * with the same words, it reads the one that has as many before it as asked.
 */
export function getWordsBox({
  drawn,
  label,
  numBefore = 0,
}: Readonly<{
  drawn: Pick<ClinicFrame, "texts">;
  label: string;
  numBefore?: number;
}>): Box {
  const text = drawn.texts.filter((candidate) => {
    return candidate.label === label;
  })[numBefore];
  if (!text) {
    throw new Error(`${label} is not on screen`);
  }
  return getLetterBoxFromDrawnText(text);
}

/** The IDs of the slots whose pair is emphasized. */
export function getHighlightedSlots(ink: readonly Ink[]): string[] {
  const found = getInkByData({ ink, name: "data-highlight" });
  return [
    ...new Set(
      found.map(({ data }) => {
        return data["data-highlight"];
      }),
    ),
  ];
}

/** Frames from one to another, both included. */
export function getFrames({
  from,
  to,
  step = 1,
}: Readonly<{ from: number; to: number; step?: number }>): number[] {
  const numFrames = Math.floor((to - from) / step) + 1;
  return Array.from({ length: numFrames }, (_, index) => {
    return from + index * step;
  });
}
