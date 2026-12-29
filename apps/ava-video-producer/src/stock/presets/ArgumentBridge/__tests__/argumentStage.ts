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
import { ArgumentBridge } from "../ArgumentBridge";
import { DEFAULT_INPUT, fixtures } from "../ArgumentBridge.fixtures";
import { inputSchema, type Input } from "../ArgumentBridge.schema";

const CHANGED = fixtures[3].input;

/** The longest copy the schema allows, in words. */
const LONG: Input = {
  premises: ["one", "two", "three"].map((id) => {
    return { id, text: "Every guest in the back row has to see the board" };
  }),
  conclusion:
    "Therefore the example board has to hang high on the longest wall",
  relationship: "requires",
  connectorText: "All of these are required for",
  premiseHeading: "Given these three fictional conditions, eh",
  showIndividualSupports: true,
};

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: DEFAULT_INPUT,
  minimum: fixtures[1].input,
  dense: fixtures[2].input,
  changed: CHANGED,
  requires: {
    ...CHANGED,
    relationship: "requires",
    connectorText: "All of these are needed",
    showIndividualSupports: true,
  },
  long: LONG,
  "wide words": {
    ...LONG,
    premises: ["one", "two", "three"].map((id) => {
      return {
        id,
        text: `${"W".repeat(15)} ${"@".repeat(15)} MMMMMMMMMMMMMMMM`,
      };
    }),
    conclusion: `${"W".repeat(20)} ${"W".repeat(21)} ${"W".repeat(21)}`,
    connectorText: "W".repeat(30),
    premiseHeading: "@".repeat(42),
    relationship: "supports",
  },
} satisfies Record<string, Input>;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

/** Every step of the type scale the preset reads, as small and large as 96. */
const TYPE_STEPS = makeStockTextExtremes({
  fontSizeSteps: ["xs", "xl", "6xl"],
});

/** The preset under each of its themes. */
export const { themeNames, makeElement, draw } = makePresetStage<Input>({
  presetId: "argument-bridge",
  Preset: ArgumentBridge,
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

/** The marks and words of one frame. */
export type ArgumentFrame = {
  markup: string;
  ink: Ink[];
  texts: DrawnText[];
  cards: Box[];
  rail: Box | undefined;
  posts: Box[];
  brackets: Box | undefined;
  /** The short lines between the rail, the connective and the conclusion. */
  lowerStub: Box | undefined;
  upperStub: Box | undefined;
};

/** Draws one frame and reads its parts. */
export function readFrame(
  options: Readonly<StageOptions<Input>>,
): ArgumentFrame {
  const markup = draw(options);
  const ink = getPaintedInkFromMarkup(markup);
  const getPart = ({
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
  const getEach = (name: string): Box[] => {
    return options.input.premises
      .map(({ id }) => {
        return getPart({ name, value: id });
      })
      .filter((box) => {
        return box !== undefined;
      });
  };
  return {
    markup,
    ink,
    texts: getDrawnStockPaintFromMarkup(markup).texts,
    cards: getEach("data-premise-card"),
    rail: getPart({ name: "data-bridge-deck" }),
    posts: getEach("data-individual-support"),
    brackets: getPart({ name: "data-required-brackets" }),
    lowerStub: getPart({ name: "data-argument-stub", value: "connector" }),
    upperStub: getPart({ name: "data-argument-stub", value: "conclusion" }),
  };
}

/** Every visible label with the box its letters fill. */
export function getWords({
  texts,
}: Readonly<ArgumentFrame>): Array<Box & { label: string; opacity: number }> {
  return texts.map((text) => {
    return {
      ...getLetterBoxFromDrawnText(text),
      label: text.label,
      opacity: text.lines[0].opacity,
    };
  });
}

/** One visible label, or undefined while it is hidden. */
export function getWord(
  frame: Readonly<ArgumentFrame>,
  label: string,
): (Box & { label: string; opacity: number }) | undefined {
  return getWords(frame).find(propEq("label", label));
}
