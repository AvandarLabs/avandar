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

/** Every step of the type scale the preset reads, as small and large as 96. */
const TYPE_STEPS = makeStockTextExtremes({
  fontSizeSteps: ["md", "xl", "2xl"],
});

/** Marks far larger than their room, or with a letter spacing of their own. */
const LARGE_MARKS = [
  { name: "larger-mark", themeId: "classic", mark: { size: "200" } },
  { name: "largest-mark", themeId: "classic", mark: { size: "2000" } },
  {
    name: "larger-studio-mark",
    themeId: "figtree-studio",
    mark: { size: "200" },
  },
  {
    name: "spaced-mark",
    themeId: "classic",
    mark: { size: "200", letterSpacing: 0.4 },
  },
  {
    name: "spaced-studio-mark",
    themeId: "inter-studio",
    mark: { size: "200", letterSpacing: 0.4 },
  },
].map(({ name, themeId, mark }) => {
  const video = { semantic: { text: { graphic: { mark } } } };
  return { name, themeId, patches: [{ other: { video } }] };
});

/** The preset under each of its themes. */
export const { themeNames, makeElement, draw } = makePresetStage<Input>({
  presetId: "qualify-apparent-conflict",
  Preset: QualifyApparentConflict,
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
    makeClassicTheme({
      name: "large-mark",
      semantic: { text: { graphic: { mark: { size: "96" } } } },
    }),
    ...LARGE_MARKS,
  ],
});

/** Schema-valid input that a theme's font can draw. */
export function getInputNames(themeName: string): InputName[] {
  const isMeasured = themeName.includes("studio");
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
  return getWords(frame).find(propEq("label", label));
}

/** The question mark's opacity and its letter's box. 0 once it has left. */
export function getMark({
  markup,
}: Readonly<ConflictFrame>): Box & { opacity: number } {
  const place = markup.indexOf("data-question-mark");
  const drawn = markup.slice(0, markup.search(/>\?<\/t/));
  const group =
    place >= 0
      ? markup.slice(place)
      : drawn.slice(
          Math.max(
            drawn.lastIndexOf('<text x="480" y="270"'),
            drawn.lastIndexOf("<g opacity="),
          ),
        );
  const [, scale = "1"] =
    group.match(/^[^>]* transform="[^"]*scale\(([^)]*)\)"/) ?? [];
  const size =
    Number(group.match(/font-size[=:]"?([\d.]+)/)![1]) * Number(scale);
  const spacing =
    Number(group.match(/letter-spacing="([\d.]+)"/)?.[1] ?? 0) * Number(scale);
  return {
    opacity: Number(group.match(/ opacity="([^"]*)"/)?.[1] ?? 1),
    // A question mark is 0.56 of its size wide in Arial, and 0.73 high.
    left: 480 - 0.28 * size - spacing / 2,
    right: 480 + 0.28 * size + spacing / 2,
    top: 270 - 0.73 * size,
    bottom: 270,
  };
}
