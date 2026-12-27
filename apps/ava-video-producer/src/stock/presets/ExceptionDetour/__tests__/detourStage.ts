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
import { ExceptionDetour } from "../ExceptionDetour";
import { DEFAULT_INPUT, fixtures } from "../ExceptionDetour.fixtures";
import { inputSchema, type Input } from "../ExceptionDetour.schema";

/** The widest copy the schema allows, in unbroken capitals. */
const WIDE: Input = {
  rule: { label: "W".repeat(48), outcome: "W".repeat(24) },
  exception: { condition: "W".repeat(34), outcome: "Y".repeat(24) },
  caseLabel: "M".repeat(34),
  pathLabels: { standard: "V".repeat(18), exception: "X".repeat(18) },
  showStandardReference: true,
  detourSide: "below",
};
/** Words that break every label into as many lines as it can need. */
const BROKEN: Input = {
  ...WIDE,
  rule: {
    label: "@@@@@@@@@@@ @@@@@@@@@@@@@@@@@@@@@@@@ @@@@@@@@@@",
    outcome: "WWWWW WWWWWWWWWW WWWWWWW",
  },
  exception: {
    condition: "WWWWWWWWW WWWWWWWWW WWWWWWWWWW WWW",
    outcome: "YYYYY YYYYYYYYYY YYYYYYY",
  },
  caseLabel: "MMMMMMMMMM MMMMMMMMMMMM MMMMMMMMMM",
};

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: DEFAULT_INPUT,
  above: { ...DEFAULT_INPUT, detourSide: "above" },
  minimum: fixtures[1].input,
  dense: fixtures[2].input,
  "dense above": { ...fixtures[2].input, detourSide: "above" },
  changed: fixtures[3].input,
  wide: WIDE,
  "wide above": { ...WIDE, detourSide: "above" },
  broken: BROKEN,
  "broken above": { ...BROKEN, detourSide: "above" },
} satisfies Record<string, Input>;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

/** Every step of the type scale the preset reads, as small and large as 96. */
const TYPE_STEPS = makeStockTextExtremes({
  fontSizeSteps: ["md", "xl", "6xl"],
});

/** The preset under each of its themes. */
export const { themeNames, makeElement, draw } = makePresetStage<Input>({
  presetId: "exception-detour",
  Preset: ExceptionDetour,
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

/** Whether a theme's font comes with measured glyphs. */
export function isMeasuredFont(themeName: string): boolean {
  return ["figtree-studio", "inter-studio"].some((id) => {
    return themeName.includes(id);
  });
}

/** The inputs a theme's font can draw inside the exception's card. */
export function getInputNames(themeName: string): InputName[] {
  return (Object.keys(INPUTS) as InputName[]).filter((name) => {
    // The bundled studio fonts hold no Chinese letters.
    return !isMeasuredFont(themeName) || !name.startsWith("dense");
  });
}

/** Marks and words a frame shows, and where the case is. */
export type DetourFrame = {
  markup: string;
  ink: Ink[];
  texts: DrawnText[];
  marker: { x: number; y: number };
  /** The drawn trace's last point. */
  traceEnd: { x: number; y: number } | undefined;
};

/** Draws one frame and reads its parts. */
export function readFrame(options: Readonly<StageOptions<Input>>): DetourFrame {
  const markup = draw(options);
  const [, x, y] = markup.match(
    /data-moving-case="true" cx="([^"]*)" cy="([^"]*)"/,
  )!;
  const trace = markup.split('data-exception-route="true"')[1];
  const numbers = trace
    ?.match(/ d="([^"]*)"/)?.[1]
    .match(/-?[\d.]+(?:e-?\d+)?/g)
    ?.map(Number);
  return {
    markup,
    ink: getPaintedInkFromMarkup(markup),
    texts: getDrawnStockPaintFromMarkup(markup).texts,
    marker: { x: Number(x), y: Number(y) },
    traceEnd: numbers && {
      x: numbers[numbers.length - 2],
      y: numbers[numbers.length - 1],
    },
  };
}

/** The ink of one named part, or undefined while it has none. */
export function getPart(
  { ink }: Readonly<DetourFrame>,
  name: string,
): Box | undefined {
  return getUnion(
    ink.filter(({ data }) => {
      return name in data;
    }),
  );
}

/** Every visible label with the box its letters fill. */
export function getWords({
  texts,
}: Readonly<DetourFrame>): Array<Box & { label: string; opacity: number }> {
  return texts.map((text) => {
    return {
      ...getLetterBoxFromDrawnText(text),
      label: text.label,
      opacity: text.lines[0].opacity,
    };
  });
}
