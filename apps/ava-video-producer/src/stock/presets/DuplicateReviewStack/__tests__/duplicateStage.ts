import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import {
  getOverlap,
  getPaintedInkFromMarkup,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { DuplicateReviewStack } from "../DuplicateReviewStack";
import { DEFAULT_INPUT, fixtures } from "../DuplicateReviewStack.fixtures";
import { inputSchema, type Input } from "../DuplicateReviewStack.schema";
import { propNotEq } from "@avandar/utils";

/** The accent the stage draws with. */
export const ACCENT = "#51a7ff";

/** Two groups of three, each word its own. `null` leaves a group open. */
function _makeThrees({
  retained,
  ...rest
}: Readonly<
  { retained: ReadonlyArray<number | null> } & Partial<Input>
>): Input {
  return {
    ...DEFAULT_INPUT,
    ...rest,
    groups: retained.map((place, group) => {
      const name = "AB"[group];
      return {
        id: `group-${name}`,
        label: `Match ${name}`,
        records: [0, 1, 2].map((index) => {
          return {
            id: `${name}${index}`,
            label: `Record ${name}${index}`,
            comparisonValue: `CODE-${name}-${index}`,
          };
        }),
        retainedId: place === null ? null : `${name}${place}`,
      };
    }),
  };
}

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: DEFAULT_INPUT,
  minimum: fixtures[1].input,
  dense: fixtures[2].input,
  changed: fixtures[3].input,
  "stacks of three": _makeThrees({ retained: [2, 0] }),
  "pairs of three": _makeThrees({
    retained: [0, 2],
    finalView: "comparison-pair",
  }),
  "pairs with an open group": _makeThrees({
    retained: [1, null],
    finalView: "comparison-pair",
    showRecordIds: false,
  }),
  "dense pairs": { ...fixtures[2].input, finalView: "comparison-pair" },
} satisfies Record<string, Input>;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

/** Every input's name. */
export const INPUT_NAMES = Object.keys(INPUTS) as InputName[];

/** The inputs whose cards close into a stack, and the ones of the pair view. */
export const [STACKS, PAIRS] = (
  ["offset-stack", "comparison-pair"] as const
).map((view) => {
  return INPUT_NAMES.filter((name) => {
    return INPUTS[name].finalView === view;
  });
});

const STAGE = makePresetStage<Input>({
  presetId: "duplicate-review-stack",
  Preset: DuplicateReviewStack,
  inputSchema,
  themes: [
    ...makeStockTextExtremes({ fontSizeSteps: ["3xs"] }),
    makeClassicTheme({
      name: "tempo-0-together",
      semantic: { motion: { tempo: 0, staggerScale: 0 } },
    }),
    makeClassicTheme({
      name: "clear-colors",
      semantic: { color: { surface: "#ffffff40", elevated: "#ffffff40" } },
    }),
  ],
});

/** The preset under each of its themes. */
export const { themeNames, draw, makeElement, getTheme } = STAGE;

/** The themes that move things in another way or at another pace. */
export const MOTION_THEMES: readonly string[] = themeNames.filter((name) => {
  return (
    name === "classic" ||
    /tempo|stagger|travel|entrance|reveal|loop-fade-30|slowest/.test(name)
  );
});

/** One record's card in a smooth theme. */
export type Card = {
  id: string;
  group: string;
  box: Box;
  /** Whether it is marked as the retained one. */
  isAccented: boolean;
  texts: DrawnText[];
  /** The parts of it that are not painted. */
  holes: Box[];
  /** A higher one is painted in front of a lower one. */
  depth: number;
};

/** A word and what is left of it beside the cards in front of it. */
export type SeenText = DrawnText & { pieces: Box[]; depth: number };

/** What one frame paints, each list from the back to the front. */
export type DuplicateFrame = {
  markup: string;
  ink: Ink[];
  texts: SeenText[];
  cards: Card[];
};

/** The first group of some markup, up to its own closing tag. */
function _getGroup(markup: string): string {
  const tags = [...markup.matchAll(/<g\b[^>]*?(\/?)>|<\/g>/g)];
  const { end } = tags.reduce<{ depth: number; end: number | undefined }>(
    ({ depth, end: found }, tag) => {
      const step = tag[0] === "</g>" ? -1 : tag[1] === "/" ? 0 : 1;
      const isEnd = found === undefined && depth + step === 0;
      return {
        depth: depth + step,
        end: isEnd ? tag.index + tag[0].length : found,
      };
    },
    { depth: 0, end: undefined },
  );
  return markup.slice(0, end);
}

/** The groups directly in the drawing's outer group, back to front. */
function _getParts(markup: string): string[] {
  const inner = markup
    .replace(/^<svg><g[^>]*>/, "")
    .replace(/<\/g><\/svg>$/, "");
  const start = inner.indexOf("<g");
  if (start < 0) {
    return [];
  }
  const part = _getGroup(inner.slice(start));
  return [
    part,
    ..._getParts(`<svg><g>${inner.slice(start + part.length)}</g></svg>`),
  ];
}

/** The rounded boxes that the clips around a part leave out of it. */
function _getHoles(part: string): Box[] {
  return [...part.matchAll(/<clipPath[^>]*><path d="([^"]*)"/g)].map(
    ([, path]) => {
      const [, x, y, across, r, down] = path
        .match(
          /ZM([-\d.e]+) ([-\d.e]+)h([-\d.e]+)a([-\d.e]+) [^v]*v([-\d.e]+)/,
        )!
        .map(Number);
      return {
        left: x - r,
        top: y,
        right: x + across + r,
        bottom: y + down + 2 * r,
      };
    },
  );
}

/** What is left of a box once another one is taken out of it. */
function _getRest({ box, hole }: Readonly<{ box: Box; hole: Box }>): Box[] {
  const shared = getOverlap(box, hole);
  if (!shared) {
    return [box];
  }
  return [
    { ...box, bottom: shared.top },
    { ...box, top: shared.bottom },
    { ...shared, left: box.left, right: shared.left },
    { ...shared, left: shared.right, right: box.right },
  ].filter(({ left, right, top, bottom }) => {
    return right - left > 1e-6 && bottom - top > 1e-6;
  });
}

function _getSeenTexts(part: string, depth: number): SeenText[] {
  const holes = _getHoles(part);
  return getDrawnStockPaintFromMarkup(`<svg>${_getBare(part)}</svg>`)
    .texts.filter(propNotEq("label", ""))
    .map((text) => {
      const { left, top, right, bottom } = text;
      const pieces = holes.reduce<Box[]>(
        (rest, hole) => {
          return rest.flatMap((box) => {
            return _getRest({ box, hole });
          });
        },
        [{ left, top, right, bottom }],
      );
      return { ...text, pieces, depth };
    });
}

/** Some markup without its clips, which other readers do not know. */
function _getBare(markup: string): string {
  return markup
    .replace(/<clipPath[\s\S]*?<\/clipPath>/g, "")
    .replace(/ clip-path="[^"]*"/g, "");
}

function _getCards(part: string, depth: number): Card[] {
  const ink = getPaintedInkFromMarkup(`<svg>${_getBare(part)}</svg>`);
  const ids = [
    ...part.matchAll(/data-candidate-id="([^"]*)" data-group-id="([^"]*)"/g),
  ];
  return ids.flatMap(([, id, group]) => {
    const surface = ink.find(({ data }) => {
      return (
        data["data-candidate-id"] === id && data["data-group-id"] === group
      );
    });
    if (!surface) {
      return [];
    }
    const { left, top, right, bottom } = surface;
    const box = { left, top, right, bottom };
    return {
      id,
      group,
      box,
      isAccented: ink.some((line) => {
        // Its border starts at its top left corner, a value's band does not.
        const isEdge = Math.abs(line.left - left) < 2 && line.top <= top + 1;
        return line.color === ACCENT && isEdge;
      }),
      texts: getDrawnStockPaintFromMarkup(
        `<svg>${_getBare(part)}</svg>`,
      ).texts.filter((text) => {
        return text.top >= top && text.bottom <= bottom && text.left >= left;
      }),
      holes: _getHoles(part),
      depth,
    };
  });
}

type FrameOptions = { name: InputName; frame: number; themeName?: string };
const FRAMES = new Map<string, DuplicateFrame>();

function _readNewFrame({
  name,
  frame,
  themeName,
}: Readonly<FrameOptions>): DuplicateFrame {
  const markup = draw({ frame, input: INPUTS[name], themeName });
  if (/NaN|Infinity/.test(markup)) {
    throw new Error(`f${frame} draws something that is no number`);
  }
  const parts = _getParts(markup);
  return {
    markup,
    ink: getPaintedInkFromMarkup(_getBare(markup)),
    texts: parts.flatMap(_getSeenTexts),
    cards: parts.flatMap(_getCards),
  };
}

/** Draws one frame and sorts its paint. */
export function readFrame(options: Readonly<FrameOptions>): DuplicateFrame {
  const { name, frame, themeName = "classic" } = options;
  const key = `${themeName}/${name}/${frame}`;
  const read = FRAMES.get(key) ?? _readNewFrame({ name, frame, themeName });
  FRAMES.set(key, read);
  return read;
}

/** Every card's box by its record, much quicker than `readFrame`. */
export function readPlaces(options: Readonly<FrameOptions>): Map<string, Box> {
  const { name, frame, themeName } = options;
  const markup = draw({ frame, input: INPUTS[name], themeName });
  return new Map(
    [
      ...markup.matchAll(
        /<rect data-candidate-id="([^"]*)"[^>]*? x="([^"]*)" y="([^"]*)" width="([^"]*)" height="([^"]*)"/g,
      ),
    ].map(([, id, ...sides]) => {
      const [left, top, width, height] = sides.map(Number);
      return [id, { left, top, right: left + width, bottom: top + height }];
    }),
  );
}
