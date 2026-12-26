import assert from "node:assert/strict";
import { propEq } from "@avandar/utils";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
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
import { AidCargoModeHandoff } from "../AidCargoModeHandoff";
import { inputSchema, type Input } from "../AidCargoModeHandoff.schema";

const TRANSPARENT = {
  ground: "#0b121940",
  surface: "#101e2840",
  elevated: "#14263240",
};

/** Themes whose letters or lines of text stand unusually close or far. */
const SPACED_THEMES = [
  { themeId: "classic", letterSpacing: 0.4 },
  { themeId: "figtree-studio", letterSpacing: 0.4 },
  { themeId: "figtree-studio", lineHeight: 0.8 },
  { themeId: "inter-studio", lineHeight: 0.8 },
].map(({ themeId, ...data }) => {
  const [name, value] = Object.entries(data)[0];
  const semantic = { text: { graphic: { data } } };
  return {
    ...makeClassicTheme({ name: `${themeId}-${name}-${value}`, semantic }),
    themeId,
  };
});

const STAGE = makePresetStage<Input>({
  presetId: "aid-cargo-mode-handoff",
  Preset: AidCargoModeHandoff,
  inputSchema,
  themes: [
    ...makeStockTextExtremes({
      fontSizeSteps: ["xs", "md"],
      textRoles: ["value", "secondary"],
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
    makeClassicTheme({
      name: "thinnest-lines",
      semantic: { stroke: { scale: 0.25 } },
    }),
    // Cards of the other brightness than the ground and the words on it.
    makeClassicTheme({
      name: "light-cards",
      semantic: { color: { surface: "#eef2f5" } },
    }),
    // Past the tempo's own range, where nothing may get out of order.
    makeClassicTheme({
      name: "tempo-0.5",
      semantic: { motion: { tempo: 0.5, staggerScale: 3 } },
    }),
    makeClassicTheme({
      name: "tempo-6",
      semantic: { motion: { tempo: 6, staggerScale: 3 } },
    }),
    // Curves that hardly set out at first, so a cue could go unseen.
    makeClassicTheme({
      name: "late-curves",
      semantic: {
        motion: Object.fromEntries(
          ["travel", "reveal", "depart"].map((step) => {
            return [step, { easing: [0.9, 0, 1, 1] }];
          }),
        ),
      },
    }),
    makeClassicTheme({ name: "tempo-0", semantic: { motion: { tempo: 0 } } }),
    // A tempo of 0 makes every duration endless, and 0 frames of it nothing
    // a number stands for.
    makeClassicTheme({
      name: "tempo-0-together",
      semantic: { motion: { tempo: 0, staggerScale: 0 } },
    }),
    ...SPACED_THEMES,
  ],
});

/** The cargo handoff under each of its themes. */
export const { themeNames, makeElement, draw, getTheme } = STAGE;

/**
 * One theme for every timing that a theme gives the handoff. Themes that
 * only look different move everything on the same frames.
 */
export const TIMED_THEMES = themeNames.filter((themeName, index) => {
  const [motion, ...earlier] = [themeName, ...themeNames.slice(0, index)].map(
    (name) => {
      return JSON.stringify(getTheme(name).semantic.motion);
    },
  );
  return !earlier.includes(motion);
});

/** The four themes that ship. */
export const BUILT_IN_THEMES = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
];

/** One parcel on one frame. */
export type DrawnParcel = {
  id: string;
  /** The carrier it stands on, or "transfer" while equipment holds it. */
  owner: string;
  x: number;
  y: number;
  /** Everything it paints, its line included. */
  box: Box;
};

/** One carrier on one frame. */
export type DrawnCarrier = { id: string; x: number; y: number; box: Box };

/** The parts of one drawn frame that the handoff's rules are read from. */
export type CargoFrame = {
  markup: string;
  ink: Ink[];
  /** Read when it is first asked for, because measured fonts take long. */
  readonly texts: DrawnText[];
  parcels: DrawnParcel[];
  carriers: DrawnCarrier[];
  /** Whatever holds parcels between two carriers. Empty without a transfer. */
  equipment: Ink[];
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

function _getGroups({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): Array<{
  id: string;
  tag: string;
  x: number;
  y: number;
}> {
  return [
    ...markup.matchAll(new RegExp(`<g ${name}="([^"]*)"[^>]*>`, "g")),
  ].map(([tag, id]) => {
    const [, x, y] = tag.match(/transform="translate\(([^ ]+) ([^)]+)\)"/)!;
    return { id, tag, x: Number(x), y: Number(y) };
  });
}

/** Finds everything that moves in the markup of one frame. */
export function getCargoFrameFromMarkup(markup: string): CargoFrame {
  const ink = getPaintedInkFromMarkup(markup);
  const parcels = _getGroups({ markup, name: "data-parcel" });
  const carriers = _getGroups({ markup, name: "data-carrier" });
  let texts: DrawnText[] | undefined;
  return {
    markup,
    ink,
    get texts() {
      texts ??= getDrawnStockPaintFromMarkup(markup).texts;
      return texts;
    },
    parcels: parcels.map(({ id, tag, x, y }) => {
      const own = getInkByData({ ink, name: "data-parcel", value: id });
      // Equipment drawn in a parcel's own group is still equipment.
      const box = getUnion(
        own.filter(({ data }) => {
          return !("data-mechanism" in data);
        }),
      )!;
      return { id, x, y, box, owner: tag.match(/data-owner="([^"]*)"/)![1] };
    }),
    carriers: carriers.map(({ id, x, y }) => {
      const own = getInkByData({ ink, name: "data-carrier", value: id });
      // An invisible carrier paints nothing, but still stands somewhere.
      const box = getUnion(own) ?? { left: x, right: x, top: y, bottom: y };
      return { id, x, y, box };
    }),
    equipment: getInkByData({ ink, name: "data-mechanism" }),
  };
}

type Clip = {
  input?: Input;
  themeName?: string;
  frames: Map<number, CargoFrame>;
};

/** The clip read last. The tests of one clip follow each other. */
let _clip: Clip = { frames: new Map() };

/**
 * Draws one frame and finds everything that moves on it. A frame that was
 * already read since the last change of input or theme is not drawn again.
 */
export function readFrame(options: Readonly<StageOptions<Input>>): CargoFrame {
  const { input, themeName, frame } = options;
  if (_clip.input !== input || _clip.themeName !== themeName) {
    _clip = { input, themeName, frames: new Map() };
  }
  const drawn =
    _clip.frames.get(frame) ?? getCargoFrameFromMarkup(draw(options));
  _clip.frames.set(frame, drawn);
  return drawn;
}

/** Everything the person who receives the load paints. */
export function getReceiverBox({ ink }: Readonly<CargoFrame>): Box {
  const own = ink.filter(({ data, left, right, top, bottom }) => {
    const isAtTheEnd = left > 880 && right < 960 && top > 280 && bottom < 392;
    return (
      isAtTheEnd &&
      ["data-carrier", "data-parcel", "data-stop-mark"].every((name) => {
        return !(name in data);
      })
    );
  });
  const box = getUnion(own);
  assert.ok(box, "nobody receives the load");
  return box;
}

/**
 * The box of the letters one text paints. Fails without that text. Of several
 * with the same words, it reads the one that has as many before it as asked.
 */
export function getWordsBox({
  texts,
  label,
  numBefore = 0,
}: Readonly<{
  texts: readonly DrawnText[];
  label: string;
  numBefore?: number;
}>): Box {
  const text = texts.filter(propEq("label", label))[numBefore];
  assert.ok(text, `${label} is not on screen`);
  return getLetterBoxFromDrawnText(text);
}

/** The number painted on each parcel, in the order of the parcels. */
export function getNumberBoxes({
  texts,
  parcels,
}: Readonly<Pick<CargoFrame, "texts" | "parcels">>): Box[] {
  const digits = texts.filter(({ label, top }) => {
    // The same numbers stand again next to the names at the bottom.
    return /^\d$/.test(label) && top < 420;
  });
  assert.equal(digits.length, parcels.length, "one number for each parcel");
  return digits.map(getLetterBoxFromDrawnText);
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
