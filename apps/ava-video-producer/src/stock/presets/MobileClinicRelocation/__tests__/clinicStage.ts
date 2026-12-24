import { prop } from "@avandar/utils";
import { createElement, type ReactNode } from "react";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  makeStockTextExtremes,
  type StockThemeExtreme,
} from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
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
import {
  MobileClinicRelocation,
  type Props as ClinicProps,
} from "../MobileClinicRelocation";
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

/** The two themes whose fonts have measured glyphs. */
const STUDIOS = ["figtree-studio", "inter-studio"];

/** Every text role the picture is set in. */
const TEXT_ROLES = ["data", "value", "label"];

/** One theme for each role, line height and font with measured glyphs. */
const LINE_HEIGHT_THEMES: StockThemeExtreme[] = STUDIOS.flatMap((themeId) => {
  return TEXT_ROLES.flatMap((role) => {
    return [0.8, 1, 1.15, 2.4, 3.5].map((lineHeight) => {
      const semantic = { text: { graphic: { [role]: { lineHeight } } } };
      const name = `${themeId}-${role}-line-height-${lineHeight}`;
      return { ...makeClassicTheme({ name, semantic }), themeId };
    });
  });
});

/** Every role at its tightest at once. */
const TIGHT_THEMES: StockThemeExtreme[] = STUDIOS.map((themeId) => {
  const graphic = Object.fromEntries(
    TEXT_ROLES.map((role) => {
      return [role, { lineHeight: 0.8 }];
    }),
  );
  const semantic = { text: { graphic } };
  return {
    ...makeClassicTheme({ name: `tight-${themeId}`, semantic }),
    themeId,
  };
});

const PAPER = { ground: "#ffffff", surface: "#ffffff", line: "#b8c4cc" };
const INK = "#edf7f4";

/** Accents that a number, a name or a ring is easily lost on. */
const ACCENT_THEMES = [
  { name: "clear-accent", color: { accent: "#ffffff40", surface: "#ffffff" } },
  {
    name: "clear-accent-on-paper",
    color: { ...PAPER, text: "#101e28", accent: "#1f6feb40" },
  },
  {
    name: "gray-accent-on-paper",
    color: {
      ...PAPER,
      text: "#333333",
      accent: "#808080",
      onAccent: "#ffffff",
    },
  },
  { name: "strongest-tint", color: {}, alpha: { tint: 1 } },
  {
    name: "strongest-tint-on-paper",
    color: { ...PAPER, text: "#101e28", accent: "#1f6feb" },
    alpha: { tint: 1 },
  },
  {
    name: "accent-like-text",
    color: { accent: INK, text: INK },
    alpha: { tint: 1 },
  },
  {
    name: "clear-accent-like-text",
    color: { accent: `${INK}80`, text: INK },
    alpha: { tint: 1 },
  },
].map(({ name, ...semantic }) => {
  return makeClassicTheme({ name, semantic });
});

/** Themes whose type steps leave room to follow them, and one below it. */
const TYPE_STEP_THEMES: StockThemeExtreme[] = [
  { name: "larger-steps", fontSizes: { "3xs": "14px", xs: "16px" } },
  { name: "largest-steps", fontSizes: { "3xs": "20px", xs: "20px" } },
  { name: "smaller-steps", fontSizes: { "3xs": "10px", xs: "12px" } },
].map(({ name, fontSizes }) => {
  return { name, themeId: "classic", patches: [{ fontSizes }] };
});

/**
 * A trace that is stronger than usual, and one that is not there at all, under
 * reveals that show next to nothing on their first frame.
 */
const TRACE_THEMES = [0.6, 0].map((ghost) => {
  return makeClassicTheme({
    name: `ghost-${ghost}`,
    semantic: {
      alpha: { ghost },
      motion: {
        reveal: { duration: 60, easing: [0, 0, 1, 1] },
        hero: 60,
        chip: 60,
      },
    },
  });
});

/** The longest fade of the clip itself, under reveals of every length. */
const LOOP_FADE_THEMES = [8, 60].map((duration) => {
  return makeClassicTheme({
    name: `slow-loop-${duration}`,
    semantic: {
      motion: {
        loopFade: { graphic: 30 },
        hero: duration,
        reveal: { duration, easing: [0, 0, 1, 1] },
      },
    },
  });
});

/** The clinic in the accent color of its theme, as a film draws it. */
function ThemedClinic(props: Readonly<ClinicProps>): ReactNode {
  const { accent } = GraphicThemeHooks.useGraphicTokens().color;
  return createElement(MobileClinicRelocation, { ...props, accent });
}

const STAGE = makePresetStage<Input>({
  presetId: "mobile-clinic-relocation",
  Preset: ThemedClinic,
  inputSchema,
  themes: [
    ...LINE_HEIGHT_THEMES,
    ...TIGHT_THEMES,
    ...ACCENT_THEMES,
    ...TYPE_STEP_THEMES,
    ...TRACE_THEMES,
    ...LOOP_FADE_THEMES,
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
export const { makeElement, draw, getTheme, getMotion } = STAGE;

/** The themes that set the line height of one role, for a test of their own. */
export const LINE_HEIGHT_THEME_NAMES = LINE_HEIGHT_THEMES.map(prop("name"));

/** Every other theme. Each rule holds under all of them. */
export const themeNames = STAGE.themeNames.filter((name) => {
  return !LINE_HEIGHT_THEME_NAMES.includes(name);
});

/** The four themes that ship. */
export const BUILT_IN_THEMES = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
];

/** The least that something shows on the frame of its cue. */
export const SEEN = 0.2;
/** What two equal numbers may differ by. */
export const EXACT = 1e-9;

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

/** Draws one frame and finds the lines and areas on it, without its words. */
export function readInk(options: Readonly<StageOptions<Input>>): Ink[] {
  return getPaintedInkFromMarkup(draw(options));
}

/** Where a site stands on the canvas. */
export function getSitePoint({ x, y }: Readonly<{ x: number; y: number }>): {
  x: number;
  y: number;
} {
  return { x: 70 + x * 430, y: 125 + y * 200 };
}

/**
 * The first whole frame on which the clinic stands at the second site,
 * whichever way it came from.
 */
export function findDock({
  themeName,
  input,
}: Readonly<{ themeName: string; input: Input }>): number {
  const end = getSitePoint(input.sites[1]);
  const dock = getFrames({ from: 50, to: 84 }).find((frame) => {
    const { x, y } = readClinic(draw({ frame, themeName, input }));
    return Math.hypot(x - end.x, y - end.y) < EXACT;
  });
  if (dock === undefined) {
    throw new Error(`The clinic never docks under ${themeName}`);
  }
  return dock;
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
