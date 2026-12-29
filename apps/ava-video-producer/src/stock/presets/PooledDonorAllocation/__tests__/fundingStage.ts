import assert from "node:assert/strict";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  makeClassicTheme,
  makePresetStage,
  type StageOptions,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { PooledDonorAllocation } from "../PooledDonorAllocation";
import { inputSchema, type Input } from "../PooledDonorAllocation.schema";
import { DRAWN_INPUTS } from "./fundingInputs";
import { valEq } from "@avandar/utils";

const TRANSPARENT = {
  ground: "#0b121940",
  surface: "#101e2840",
  elevated: "#14263240",
};
const LATE = { easing: [0.9, 0, 1, 1] };

const OWN_THEMES = [
  { name: "transparent-surfaces", semantic: { color: TRANSPARENT } },
  {
    name: "light-ground",
    semantic: {
      color: { ground: "#ffffff", surface: "#eef2f5", line: "#b8c4cc" },
    },
  },
  { name: "thinnest-lines", semantic: { stroke: { scale: 0.25 } } },
  // Cards as round as a theme may name them.
  { name: "round-cards", semantic: { corner: { card: 9999 } } },
  {
    name: "wide-counts",
    semantic: { text: { graphic: { value: { letterSpacing: 0.4 } } } },
  },
  {
    name: "widest-counts",
    semantic: { text: { graphic: { value: { letterSpacing: 1.5 } } } },
  },
  // Past the tempo's own range, where nothing may get out of order.
  {
    name: "tempo-0.5",
    semantic: { motion: { tempo: 0.5, staggerScale: 3 } },
  },
  { name: "tempo-6", semantic: { motion: { tempo: 6, staggerScale: 3 } } },
  { name: "tempo-0", semantic: { motion: { tempo: 0 } } },
  // An endless frame times no stagger is not a number.
  {
    name: "tempo-0-together",
    semantic: { motion: { tempo: 0, staggerScale: 0 } },
  },
  // Curves that hardly set out at first, so a cue could go unseen.
  {
    name: "late-curves",
    semantic: {
      motion: { entrance: LATE, travel: LATE, reveal: LATE, depart: LATE },
    },
  },
  {
    name: "tight-lines",
    semantic: { text: { graphic: { data: { lineHeight: 0.8 } } } },
  },
];

/** Requests without credits are drawn as they are, all else is parsed. */
const drawnSchema = {
  parse: (value: unknown): Input => {
    const drawnOnly = Object.values(DRAWN_INPUTS).find(valEq(value));
    return drawnOnly ?? inputSchema.parse(value);
  },
};

const STAGE = makePresetStage<Input>({
  presetId: "pooled-donor-allocation",
  Preset: PooledDonorAllocation,
  inputSchema: drawnSchema,
  themes: [
    ...makeStockTextExtremes({
      fontSizeSteps: ["10", "xs", "md", "4xl"],
      textRoles: ["value", "secondary"],
    }),
    ...OWN_THEMES.map(makeClassicTheme),
  ],
});

/** The pooled fund under each of its themes. */
export const { themeNames, makeElement, draw, getTheme } = STAGE;

/** The four themes that ship. */
export const BUILT_IN_THEMES = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
];

/** One theme for every timing a theme gives the clip. */
export const TIMED_THEMES = themeNames.filter((themeName, index) => {
  const [motion, ...earlier] = [themeName, ...themeNames.slice(0, index)].map(
    (name) => {
      return JSON.stringify(getTheme(name).semantic.motion);
    },
  );
  return !earlier.includes(motion);
});

/** Who has a credit on a frame. */
export type CreditOwner = "donor" | "pool" | "coordinator" | "request";

/** One credit on one frame. */
export type DrawnCredit = {
  /** The index of its donor and its own, for example `0:2`. */
  id: string;
  donorIndex: number;
  owner: CreditOwner;
  /** The request it has arrived at. */
  request: string | undefined;
  earmark: string | undefined;
  x: number;
  y: number;
  /** Its body with the line around it, and below it its tag or diamond. */
  body: Box;
  tag: Box;
};

/** The parts of one drawn frame that the rules are read from. */
export type FundingFrame = {
  markup: string;
  ink: Ink[];
  /** Read when it is first asked for, because measured fonts take long. */
  readonly texts: DrawnText[];
  credits: DrawnCredit[];
  /** What the coordinator holds a batch with. Empty while it is folded. */
  bracket: Ink[];
};

/** The ink around which one `data-*` name stands, with a value if given. */
export function getInkByData({
  ink,
  name,
  value,
}: Readonly<{ ink: readonly Ink[]; name: string; value?: string }>): Ink[] {
  return ink.filter(({ data }) => {
    return name in data && (value === undefined || data[name] === value);
  });
}

/** Everything one part of the picture paints. Fails without any of it. */
export function getPartBox(
  options: Readonly<{ ink: readonly Ink[]; name: string; value?: string }>,
): Box {
  const box = getUnion(getInkByData(options));
  assert.ok(box, `no ${options.name} ${options.value ?? ""}`);
  return box;
}

function _getCredits({
  markup,
  ink,
}: Readonly<{ markup: string; ink: readonly Ink[] }>): DrawnCredit[] {
  return [...markup.matchAll(/<g data-token="([^"]*)"[^>]*>/g)].map(
    ([group, id]) => {
      const read = (name: string): string | undefined => {
        return group.match(new RegExp(` ${name}="([^"]*)"`))?.[1];
      };
      const own = getInkByData({ ink, name: "data-token", value: id });
      const [x, y] = [Number(read("data-x")), Number(read("data-y"))];
      const tag = own.filter(({ top }) => {
        return top >= y + 7;
      });
      const body = own.filter((part) => {
        return !tag.includes(part);
      });
      return {
        ...{ id, x, y, donorIndex: Number(id.split(":")[0]) },
        owner: read("data-owner") as CreditOwner,
        request: read("data-request"),
        earmark: read("data-earmark"),
        body: getUnion(body)!,
        tag: getUnion(tag)!,
      };
    },
  );
}

/** Finds everything that moves in the markup of one frame. */
export function getFundingFrameFromMarkup(markup: string): FundingFrame {
  const ink = getPaintedInkFromMarkup(markup);
  let texts: DrawnText[] | undefined;
  return {
    markup,
    ink,
    get texts() {
      texts ??= getDrawnStockPaintFromMarkup(markup).texts;
      return texts;
    },
    credits: _getCredits({ markup, ink }),
    bracket: getInkByData({ ink, name: "data-allocation-scoop" }),
  };
}

type Clip = {
  input?: Input;
  themeName?: string;
  frames: Map<number, FundingFrame>;
};

/** The clip read last. The tests of one clip follow each other. */
let _clip: Clip = { frames: new Map() };

/**
 * Draws one frame and finds everything that moves on it. A frame that was
 * already read since the last change of input or theme is not drawn again.
 */
export function readFrame(
  options: Readonly<StageOptions<Input>>,
): FundingFrame {
  const { input, themeName, frame } = options;
  if (_clip.input !== input || _clip.themeName !== themeName) {
    _clip = { input, themeName, frames: new Map() };
  }
  const drawn =
    _clip.frames.get(frame) ?? getFundingFrameFromMarkup(draw(options));
  _clip.frames.set(frame, drawn);
  return drawn;
}

/** The number painted in a text with this `data-*` name, if there is one. */
export function getCount({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): number | undefined {
  const text = markup.match(
    new RegExp(`<text[^>]* ?${name}[^>]*>(?:<tspan[^>]*>)?(\\d+)<`),
  );
  return text ? Number(text[1]) : undefined;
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

/** The first frame of the theme's way out at the end of the loop. */
export function getLoopFadeStart(themeName: string): number {
  return 180 - getTheme(themeName).semantic.motion.loopFade.graphic;
}
