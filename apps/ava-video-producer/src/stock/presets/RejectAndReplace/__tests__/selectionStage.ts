import { propEq } from "@avandar/utils";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { getHandDrawnInkFromMarkup } from "../../../primitives/SteadyShape/__tests__/getHandDrawnInkFromMarkup";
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
import { RejectAndReplace } from "../RejectAndReplace";
import { DEFAULT_INPUT, fixtures } from "../RejectAndReplace.fixtures";
import { inputSchema, type Input } from "../RejectAndReplace.schema";

/** Both reasons at the 42 characters the schema allows, in words. */
const LONG_REASONS: Input = {
  ...DEFAULT_INPUT,
  rejected: {
    label: "Fixed studio easel",
    reason: "Stays bolted to the studio floor all year.",
  },
  replacement: {
    label: "Folding travel easel",
    reason: "Folds flat and packs for the workshop trip",
  },
};

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: DEFAULT_INPUT,
  minimum: fixtures[1].input,
  dense: fixtures[2].input,
  changed: fixtures[3].input,
  "long reasons": LONG_REASONS,
  "wide words": {
    ...DEFAULT_INPUT,
    criterion: "WWWWWWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWWW",
    rejected: { label: "W".repeat(24), reason: "W".repeat(42) },
    replacement: { label: "@".repeat(24), reason: "@".repeat(42) },
    decisionLabels: { rejected: "W".repeat(16), selected: "@".repeat(16) },
  },
} satisfies Record<string, Input>;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

/** Every step of the type scale the preset reads, as small and large as 96. */
const TYPE_STEPS = makeStockTextExtremes({
  fontSizeSteps: ["xs", "md", "xl", "6xl"],
});

/** The preset under each of its themes. */
export const { themeNames, makeElement, draw, getTheme } =
  makePresetStage<Input>({
    presetId: "reject-and-replace",
    Preset: RejectAndReplace,
    inputSchema,
    themes: [
      ...TYPE_STEPS,
      // Every duration endless, and a stagger of endless times nothing.
      makeClassicTheme({
        name: "tempo-0-together",
        semantic: { motion: { tempo: 0, staggerScale: 0 } },
      }),
      makeClassicTheme({
        name: "slow-start",
        semantic: { motion: { travel: { easing: [0.9, 0, 1, 0.4] } } },
      }),
    ],
  });

/** Schema-valid input that a theme's font can draw. */
export function getInputNames(themeName: string): InputName[] {
  const isMeasured = ["figtree-studio", "inter-studio"].some((id) => {
    return themeName.includes(id);
  });
  return (Object.keys(INPUTS) as InputName[]).filter((name) => {
    // The bundled studio fonts hold no Chinese letters.
    return !isMeasured || name !== "dense";
  });
}

/** The parts of one drawn frame. */
export type SelectionFrame = {
  markup: string;
  ink: Ink[];
  texts: DrawnText[];
  slot: Box | undefined;
  rejected: Box | undefined;
  replacement: Box | undefined;
  link: Box | undefined;
};

/** Draws one frame and sorts its paint. */
export function readFrame(
  options: Readonly<StageOptions<Input>>,
): SelectionFrame {
  const markup = draw(options);
  const ink = getPaintedInkFromMarkup(markup);
  const getBox = ({
    name,
    value,
  }: {
    name: string;
    value?: string;
  }): Box | undefined => {
    return getUnion(
      ink.filter(({ data }) => {
        return value === undefined ? name in data : data[name] === value;
      }),
    );
  };
  return {
    markup,
    ink,
    texts: getDrawnStockPaintFromMarkup(markup).texts,
    slot: getBox({ name: "data-selection-slot" }),
    rejected: getBox({ name: "data-option", value: "rejected" }),
    replacement: getBox({ name: "data-option", value: "replacement" }),
    link: _getLink({ ink, markup }),
  };
}

/**
 * The criterion link's paint. Its foot lies under the letters. Its lower end is
 * cut square, so a hand-drawn line ends at its last point and not half its
 * width further.
 */
function _getLink({
  ink,
  markup,
}: Readonly<{ ink: readonly Ink[]; markup: string }>): Box | undefined {
  const box = getUnion(
    ink.filter(({ data }) => {
      return "data-criterion-link" in data;
    }),
  );
  const drawn = getHandDrawnInkFromMarkup(
    markup.slice(markup.indexOf("data-criterion-link=")).split("</g></g>")[0],
  );
  const ys = drawn.flatMap(({ points }) => {
    return points.map(({ y }) => {
      return y;
    });
  });
  return box && ys.length > 0 ? { ...box, bottom: Math.max(...ys) } : box;
}

/** The middle of a card, which a hand-drawn outline only comes close to. */
export function getCardCenter(
  { markup }: Readonly<SelectionFrame>,
  option: "rejected" | "replacement",
): number {
  const place = markup.match(
    new RegExp(
      `data-option="${option}"[^>]* transform="translate\\(([^ ]+) 0\\)"`,
    ),
  );
  return Number(place![1]);
}

/** The middle of the slot both options take. */
export const SLOT_CENTER = 520;

/** The box a visible label's letters fill, or undefined while it is hidden. */
export function getWords(
  { texts }: Readonly<SelectionFrame>,
  label: string,
): (Box & { opacity: number }) | undefined {
  const text = texts.find(propEq("label", label));
  return (
    text && {
      ...getLetterBoxFromDrawnText(text),
      opacity: text.lines[0].opacity,
    }
  );
}
