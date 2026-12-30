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
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { PipelineStepSplice } from "../PipelineStepSplice";
import { fixtures } from "../PipelineStepSplice.fixtures";
import { inputSchema, type Input } from "../PipelineStepSplice.schema";

/** The accent the stage draws with. */
export const ACCENT = "#51a7ff";

/** A chain with one step inserted at an index, every word at its longest. */
function _makeWidest({
  numSteps,
  insertedIndex,
}: Readonly<{ numSteps: number; insertedIndex: number }>): Input {
  return {
    ...fixtures[2].input,
    steps: Array.from({ length: numSteps }, (_, index) => {
      return {
        id: `step ${index}`,
        label: "W".repeat(24),
        isInserted: index === insertedIndex,
      };
    }),
  };
}

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: fixtures[0].input,
  minimum: fixtures[1].input,
  dense: fixtures[2].input,
  changed: fixtures[3].input,
  whitespace: fixtures[4].input,
  "preview off": { ...fixtures[0].input, showPreview: false },
  "widest 3": _makeWidest({ numSteps: 3, insertedIndex: 1 }),
  "widest 4 left": _makeWidest({ numSteps: 4, insertedIndex: 1 }),
  "widest 4 right": _makeWidest({ numSteps: 4, insertedIndex: 2 }),
  "widest 5 middle": _makeWidest({ numSteps: 5, insertedIndex: 2 }),
  "widest 5 right": _makeWidest({ numSteps: 5, insertedIndex: 3 }),
} satisfies Record<string, Input>;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

const STAGE = makePresetStage<Input>({
  presetId: "pipeline-step-splice",
  Preset: PipelineStepSplice,
  inputSchema,
  themes: [
    ...makeStockTextExtremes({ fontSizeSteps: ["xs"], textRoles: ["value"] }),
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
    /tempo|stagger|travel|reveal|entrance|loop-fade-30|slowest/.test(name)
  );
});

/** The inputs a theme can draw: the studio fonts hold no tab or line break. */
export function getNames(themeName: string): InputName[] {
  return (Object.keys(INPUTS) as InputName[]).filter((name) => {
    return name !== "whitespace" || !/studio/.test(themeName);
  });
}

/** One module's place, by its index in the final order. */
type Module = { left: number; top: number };

/** What one frame paints. */
export type SpliceFrame = {
  markup: string;
  ink: Ink[];
  texts: DrawnText[];
  modules: Module[];
};

type FrameOptions = { name: InputName; frame: number; themeName?: string };

/** Frames that were read already. Tests of one theme share most of theirs. */
const FRAMES = new Map<string, SpliceFrame>();

/** Draws one frame and sorts its paint. */
export function readFrame(options: Readonly<FrameOptions>): SpliceFrame {
  const { name, frame, themeName = "classic" } = options;
  const key = `${themeName}/${name}/${frame}`;
  const read = FRAMES.get(key) ?? _readNewFrame({ name, frame, themeName });
  FRAMES.set(key, read);
  return read;
}

function _readNewFrame({
  name,
  frame,
  themeName,
}: Readonly<Required<FrameOptions>>): SpliceFrame {
  const markup = draw({ frame, input: INPUTS[name], themeName });
  if (/NaN|Infinity/.test(markup)) {
    throw new Error(`f${frame} draws something that is no number`);
  }
  return {
    markup,
    ink: getPaintedInkFromMarkup(markup),
    texts: getDrawnStockPaintFromMarkup(markup).texts,
    modules: [
      ...markup.matchAll(
        /data-step="[^"]*" transform="translate\(([^ ]*) ([^)]*)\)"/g,
      ),
    ].map(([, left, top]) => {
      return { left: Number(left), top: Number(top) };
    }),
  };
}

/** The paint that carries a data name, and a value of it when one is given. */
export function getInk({
  ink,
  name,
  value,
}: Readonly<{ ink: readonly Ink[]; name: string; value?: string }>): Ink[] {
  return ink.filter(({ data }) => {
    return value === undefined ? name in data : data[name] === value;
  });
}

/** The box around some paint that has to be there. */
export function getBox(ink: readonly Ink[]): Box {
  const box = getUnion(ink);
  if (!box) {
    throw new Error("There is no paint");
  }
  return box;
}

/** The index of the inserted step in the final order. */
export function getInsertedIndex(name: InputName): number {
  return INPUTS[name].steps.findIndex(({ isInserted }) => {
    return isInserted;
  });
}
