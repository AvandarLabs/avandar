import { prop } from "@avandar/utils";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import {
  getPaintedInkFromMarkup,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  makeClassicTheme,
  makePresetStage,
  type StageOptions,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { ColdChainCustody } from "../ColdChainCustody";
import { DEFAULT_INPUT, fixtures } from "../ColdChainCustody.fixtures";
import { inputSchema, type Input } from "../ColdChainCustody.schema";

type Crate = Input["crates"][number];
type StopKind = Input["stops"][number]["kind"];

const [, { input: MINIMUM }, { input: DENSE }, { input: CHANGED }] = fixtures;

/** Three words that each take a line of a legend entry. */
const LOOSE_COPY = "WWWWWWWWWWWWW WWWWWWWWWWWWW WWWWWWWWWWWWWW";

/** As many containers and as much text as the schema allows. */
const FIVE: Input = {
  ...CHANGED,
  stops: DEFAULT_INPUT.stops.map((stop) => {
    return { ...stop, label: "W WWWWWWWWWWWWWWWWWWWWWW" };
  }),
  crates: Array.from({ length: 5 }, (_, index): Crate => {
    return {
      ...CHANGED.crates[index % 3],
      id: `${"W".repeat(15)}${index}`,
      label: "W WWWWWWWWWWWWWWWWWW",
      kind: index % 2 === 0 ? "carrier" : "specimen",
    };
  }),
  copy: Object.fromEntries(
    Object.keys(DEFAULT_INPUT.copy).map((key) => {
      return [key, LOOSE_COPY];
    }),
  ) as Input["copy"],
};

/** The same five containers with names and captions made of plain words. */
const FIVE_WORDS: Input = {
  ...FIVE,
  stops: [
    "Regional storage depot A",
    "Refrigerated transport B",
    "District health clinic C",
  ].map((label, index) => {
    return { ...DEFAULT_INPUT.stops[index], label };
  }),
  crates: FIVE.crates.map((crate, index) => {
    return {
      ...crate,
      id: `SPECIMEN-2026-0${index}`,
      label: `Vaccine carrier no ${index}`,
    };
  }),
  copy: {
    schematic: "Schematic route, not to scale or location",
    total: "Containers in this fictional shipment here",
    logged: "Monitoring record logged at this stop here",
    review: "Monitoring record flagged for later review",
    missing: "Monitoring record is missing at this stop",
    arrival: "Containers received at the last stop here",
    acknowledged: "Receipt acknowledged by the receiving site",
    receiptMissing: "No acknowledgement recorded from this site",
    sealIntact: "Tamper seal recorded intact on arrival now",
    sealBroken: "Tamper seal recorded broken on arrival now",
    sealUnknown: "Tamper seal state not recorded on arrival",
  },
};

/**
 * Names that hang low on one line or two, are wide, take three lines, or end
 * in brackets.
 */
const NAMES = [
  "ggggggggggggggggggg0",
  "W WWWWWWWWWWWWWWWWWW",
  "@@ @@@@@@@@@@@@@@ @@",
  "QgjpyQgjpyQgjpyQgjpy",
  "Transport box ({[4]}",
];

function _makeInputWithStopKinds(kinds: readonly StopKind[]): Input {
  return {
    ...DEFAULT_INPUT,
    stops: DEFAULT_INPUT.stops.map((stop, index) => {
      return { ...stop, kind: kinds[index] };
    }),
  };
}

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: DEFAULT_INPUT,
  changed: CHANGED,
  one: { ...CHANGED, crates: CHANGED.crates.slice(0, 1) },
  minimum: MINIMUM,
  dense: DENSE,
  five: FIVE,
  "five-words": FIVE_WORDS,
  "five-names": {
    ...FIVE_WORDS,
    crates: FIVE_WORDS.crates.map((crate, index) => {
      return { ...crate, label: NAMES[index] };
    }),
  },
  "five-at-signs": {
    ...FIVE,
    crates: FIVE.crates.map((crate, index) => {
      return { ...crate, id: `${"@".repeat(15)}${index}` };
    }),
  },
  "other-stops": _makeInputWithStopKinds([
    "collector",
    "courier",
    "laboratory",
  ]),
} satisfies Record<string, Input>;

/**
 * An input without its globe, whose coastlines take most of the time a frame
 * takes to draw. For checks of many frames that have nothing to do with it.
 */
export function withoutGlobe(input: Input): Input {
  return { ...input, geographyMode: "schematic-only" };
}

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

const TRANSPARENT = {
  ground: "#0b121940",
  surface: "#101e2840",
  elevated: "#14263240",
};

/** Classic with one letter spacing, in shares of the type size. */
function _makeTrackedTheme({
  name,
  ...data
}: Readonly<{
  name: string;
  letterSpacing: number;
  lineHeight?: number;
}>): ReturnType<typeof makeClassicTheme> {
  return makeClassicTheme({
    name,
    semantic: { text: { graphic: { data } } },
  });
}

/** Letter spacings a theme can name, and one past the widest. */
const TRACKED_THEMES = [
  ...[-0.1, 0.1, 0.4, 0.6].map((letterSpacing) => {
    return _makeTrackedTheme({
      name: `tracking-${letterSpacing}`,
      letterSpacing,
    });
  }),
  _makeTrackedTheme({
    name: "tracked-and-tall",
    letterSpacing: 0.4,
    lineHeight: 3.5,
  }),
  {
    ..._makeTrackedTheme({ name: "tracked-studio", letterSpacing: 0.4 }),
    themeId: "figtree-studio",
  },
];

const STAGE = makePresetStage<Input>({
  presetId: "cold-chain-custody",
  Preset: ColdChainCustody,
  inputSchema,
  themes: [
    ...makeStockTextExtremes({
      fontSizeSteps: ["3xs", "xs"],
      textRoles: ["value"],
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
    // The slowest and the most spread out a theme gets, fading out earliest.
    makeClassicTheme({
      name: "slow-overshoot",
      semantic: {
        motion: {
          tempo: 0.8,
          staggerScale: 3,
          loopFade: { graphic: 30 },
          travel: { easing: [0.34, 1.56, 0.64, 1] },
        },
      },
    }),
    // Outside the tempo's own range, where nothing may get out of order.
    makeClassicTheme({
      name: "tempo-0.5",
      semantic: { motion: { tempo: 0.5, staggerScale: 3 } },
    }),
    makeClassicTheme({
      name: "slowest-reveal",
      semantic: { motion: { tempo: 0.8, reveal: { duration: 60 } } },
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
          chip: 0,
        },
      },
    }),
    makeClassicTheme({
      name: "own-dashes",
      semantic: { dash: { pending: [7, 2] } },
    }),
    // Guides that a theme makes so faint that nothing is left of them.
    makeClassicTheme({
      name: "no-guides",
      semantic: { alpha: { guide: 0 } },
    }),
    ...TRACKED_THEMES,
  ],
});

/** The custody route under each of its themes. */
export const { themeNames, makeElement, draw, getTheme } = STAGE;

/** The four themes that ship. */
export const BUILT_IN_THEMES = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
];

/** Whether a theme's font has every character of an input. */
export function isDrawable({
  themeName,
  inputName,
}: Readonly<{ themeName: string; inputName: InputName }>): boolean {
  return !(themeName.endsWith("-studio") && inputName === "dense");
}

/** One container on one frame. */
export type DrawnContainer = { id: string; x: number; y: number };

/** One stop's facts of one container. */
export type DrawnFacts = {
  crateId: string;
  stopId: string;
  opacity: number;
  /** The painted marks, without anything drawn around them. */
  ink: Ink[];
};

/** One text as it is painted, with the pose of its first line. */
export type CustodyText = DrawnText & { opacity: number; baselineY: number };

/** The parts of one drawn frame the custody rules are read from. */
export type CustodyFrame = {
  markup: string;
  ink: Ink[];
  texts: CustodyText[];
  containers: DrawnContainer[];
  facts: DrawnFacts[];
};

/** The containers in the order of their rows. */
export function readContainers(markup: string): DrawnContainer[] {
  return [
    ...markup.matchAll(
      /<g data-moving-container="([^"]*)" transform="translate\(([^ ]+) ([^)]+)\)"/g,
    ),
  ].map(([, id, x, y]) => {
    return { id, x: Number(x), y: Number(y) };
  });
}

/** Whether ink belongs to the emphasis around unresolved facts. */
export function isEmphasis({ data }: Readonly<Ink>): boolean {
  return "data-exceptions" in data;
}

function _readFacts({
  ink,
  input,
}: Readonly<{ ink: readonly Ink[]; input: Input }>): DrawnFacts[] {
  return input.crates.flatMap((crate) => {
    return input.stops.flatMap((stop) => {
      const own = ink.filter((piece) => {
        return (
          piece.data["data-container"] === crate.id &&
          piece.data["data-stop"] === stop.id &&
          !isEmphasis(piece)
        );
      });
      return own.length === 0
        ? []
        : [
            {
              crateId: crate.id,
              stopId: stop.id,
              opacity: Math.max(...own.map(prop("opacity"))),
              ink: own,
            },
          ];
    });
  });
}

/** Whether a text is one of the counts. */
export function isCount({ label }: Readonly<DrawnText>): boolean {
  return /^\d$/.test(label);
}

/** Letters and digits that end on their line. */
const STANDING = /^[A-IK-PR-Za-fhik-or-xz0-9 ]+$/;

/**
 * The part of a text's room that its characters take. Every text is given
 * room for an accent above it and a tail below. A digit needs neither, and a
 * last line without tails ends on its baseline.
 */
function _readText(text: DrawnText): CustodyText {
  const [{ opacity, baselineY = text.y }] = text.lines;
  const last = text.lines[text.lines.length - 1];
  const { baselineY: lastY = text.y, fontSize = 0, text: words = "" } = last;
  return {
    ...text,
    opacity,
    baselineY,
    top: isCount(text)
      ? Math.max(text.top, baselineY - 0.74 * fontSize)
      : text.top,
    bottom: STANDING.test(words) ? lastY + 0.02 * fontSize : text.bottom,
  };
}

/** Draws one frame and finds the containers and their facts. */
export function readFrame(
  options: Readonly<StageOptions<Input>>,
): CustodyFrame {
  const markup = draw(options);
  const ink = getPaintedInkFromMarkup(markup);
  return {
    markup,
    ink,
    texts: getDrawnStockPaintFromMarkup(markup).texts.map(_readText),
    containers: readContainers(markup),
    facts: _readFacts({ ink, input: options.input }),
  };
}

/** Whole frames from one to another, both included. */
export function getFrames({
  from,
  to,
  step = 1,
}: Readonly<{ from: number; to: number; step?: number }>): number[] {
  return Array.from(
    { length: Math.floor((to - from) / step) + 1 },
    (_, index) => {
      return from + index * step;
    },
  );
}
