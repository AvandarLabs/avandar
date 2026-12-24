import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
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
import { QualifyApparentConflict } from "../QualifyApparentConflict";
import { DEFAULT_INPUT, fixtures } from "../QualifyApparentConflict.fixtures";
import { inputSchema, type Input } from "../QualifyApparentConflict.schema";

/** The longest copy the schema allows, in words. */
const LONG: Input = {
  statements: [
    {
      id: "early",
      claim: "A fictional sketch may have very loose ink",
      context: "While the first idea gets drawn",
    },
    {
      id: "late",
      claim: "A fictional sketch must have precise edges",
      context: "Once a print shop is to cut it",
    },
  ],
  openingLabel: "Do these two claims clash?",
  qualifier: "Each claim holds at its own stage of the very same fictional job",
  connectorLabel: "Both are right in the end,",
  contextPlacement: "above",
  showCentralDivider: true,
};
/** The widest letters, in words that break into as many lines as they can. */
const WIDE: Input = {
  ...LONG,
  statements: [
    {
      id: "early",
      claim: "WWWWWWWWWWWWWW WWWWWWWWWWWWWW WWWWWWWWWWWW",
      context: "WWWWWWWWWWWWWW WWWWWWWWWWWWWW WW",
    },
    { id: "late", claim: "@".repeat(42), context: "M".repeat(32) },
  ],
  openingLabel: "@".repeat(26),
  qualifier: `${"W".repeat(31)} ${"W".repeat(32)}`,
  connectorLabel: "W".repeat(26),
};

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: DEFAULT_INPUT,
  minimum: fixtures[1].input,
  dense: fixtures[2].input,
  changed: fixtures[3].input,
  long: LONG,
  "long below": { ...LONG, contextPlacement: "below" },
  wide: WIDE,
  "wide below": {
    ...WIDE,
    contextPlacement: "below",
    showCentralDivider: false,
  },
} satisfies Record<string, Input>;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

/** The preset under each of its themes. */
export const { themeNames, makeElement, draw } = makePresetStage<Input>({
  presetId: "qualify-apparent-conflict",
  Preset: QualifyApparentConflict,
  inputSchema,
  themes: [
    // Every duration endless, and a stagger of endless times nothing.
    makeClassicTheme({
      name: "tempo-0-together",
      semantic: { motion: { tempo: 0, staggerScale: 0 } },
    }),
    makeClassicTheme({
      name: "slow-start",
      semantic: { motion: { travel: { easing: [0.9, 0, 1, 0.4] } } },
    }),
    makeClassicTheme({
      name: "large-mark",
      semantic: { text: { graphic: { mark: { size: "96" } } } },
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
export type ConflictFrame = {
  markup: string;
  ink: Ink[];
  texts: DrawnText[];
  /** The two panels, the first statement's first. */
  panels: Box[];
  divider: Box | undefined;
  brace: Box | undefined;
};

/** Draws one frame and reads its parts. */
export function readFrame(
  options: Readonly<StageOptions<Input>>,
): ConflictFrame {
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
  return {
    markup,
    ink,
    texts: getDrawnStockPaintFromMarkup(markup).texts,
    panels: options.input.statements
      .map(({ id }) => {
        return getPart({ name: "data-statement-panel", value: id });
      })
      .filter((box) => {
        return box !== undefined;
      }),
    divider: getPart({ name: "data-context-divider" }),
    brace: getPart({ name: "data-joining-brace" }),
  };
}

/** A visible label with the box its letters fill. */
export type Word = Box & { label: string; opacity: number };

/** Every visible label but the question mark. */
export function getWords({ texts }: Readonly<ConflictFrame>): Word[] {
  return texts
    .filter(({ label }) => {
      return label !== "?" && label !== "";
    })
    .map((text) => {
      return {
        ...getLetterBoxFromDrawnText(text),
        label: text.label,
        opacity: text.lines[0].opacity,
      };
    });
}

/** The first visible label with this text, or undefined while it is hidden. */
export function getWord(
  frame: Readonly<ConflictFrame>,
  label: string,
): Word | undefined {
  return getWords(frame).find((word) => {
    return word.label === label;
  });
}

/** The question mark's opacity and box. 0 once it has left. */
export function getMark({ markup }: Readonly<ConflictFrame>): {
  opacity: number;
  left: number;
  right: number;
} {
  // A bundled font's mark is drawn in a group that holds its opacity.
  const element =
    markup.match(/<text x="480" y="270"[^>]*>/)?.[0] ??
    markup.match(
      /<g opacity="[^"]*" aria-hidden="true">(?:(?!<\/g>).)*data-text-slot="mark"/,
    )![0];
  const size = Number(element.match(/font-size[=:]"?([\d.]+)/)![1]);
  return {
    opacity: Number(element.match(/ opacity="([^"]*)"/)?.[1] ?? 1),
    // A question mark is 0.56 of its size wide in Arial.
    left: 480 - 0.28 * size,
    right: 480 + 0.28 * size,
  };
}
