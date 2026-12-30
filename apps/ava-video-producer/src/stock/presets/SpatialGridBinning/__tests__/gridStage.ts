import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { SpatialGridBinning } from "../SpatialGridBinning";
import {
  CHANGED_INPUT,
  DEFAULT_INPUT,
  fixtures,
} from "../SpatialGridBinning.fixtures";
import { inputSchema, type Input } from "../SpatialGridBinning.schema";

/** Draws the preset under every theme its tests use. */
export const gridStage = makeCardStage<Input>({
  presetId: "spatial-grid-binning",
  Preset: SpatialGridBinning,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "2xl"],
});

const THIRDS = { columns: 3, rows: 3 };

/** Inputs by what each one shows. */
export const GRID_INPUTS = {
  default: DEFAULT_INPUT,
  /** One point in the last corner. */
  minimum: fixtures[1].input,
  /** Twelve points in one box of nine. */
  dense: fixtures[2].input,
  /**
   * Two corners and the middle, without ghosts. The studio fonts do not hold
   * the last ID of the fixture.
   */
  changed: {
    ...CHANGED_INPUT,
    points: CHANGED_INPUT.points.map(({ id, ...place }) => {
      return { ...place, id: id === "界" ? "É" : id };
    }),
  },
  /** Points a hair before and after the inner lines. */
  thirds: {
    ...DEFAULT_INPUT,
    grid: THIRDS,
    points: [
      { id: "a", x: 33.3, y: 15 },
      { id: "b", x: 33.4, y: 28 },
      { id: "c", x: 66.6, y: 45 },
      { id: "d", x: 66.7, y: 56 },
      { id: "e", x: 84, y: 66.7 },
      { id: "f", x: 15, y: 66.6 },
    ],
  },
  /** Five points in one of four boxes: one more than stand side by side. */
  five: {
    ...DEFAULT_INPUT,
    points: ["a", "b", "c", "d", "e"].map((id, index) => {
      return { id, x: 60 + index * 9, y: 60 + (index % 2) * 30 };
    }),
  },
  /** Twelve points all over nine boxes, the largest IDs. */
  spread: {
    ...DEFAULT_INPUT,
    grid: THIRDS,
    points: Array.from({ length: 12 }, (_, index) => {
      return {
        id: `${"W".repeat(10)}${String(index).padStart(2, "0")}`,
        x: [0, 40, 70, 100][index % 4],
        y: [0, 50, 100][Math.floor(index / 4)],
      };
    }),
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const GRID_INPUT_NAMES = Object.keys(GRID_INPUTS) as ReadonlyArray<
  keyof typeof GRID_INPUTS
>;

/** One token as it is painted, in the order of the input's points. */
export type Token = { id: string; cell: number; x: number; y: number };

/** The tokens of a frame, under themes that draw plain circles. */
export function getTokensFromMarkup(markup: string): Token[] {
  return [...markup.matchAll(/<circle [^>]*data-count-token="[^>]*>/g)].map(
    ([tag]) => {
      const read = (name: string): string => {
        return tag.match(new RegExp(` ${name}="([^"]*)"`))![1];
      };
      return {
        id: read("data-count-token"),
        cell: Number(read("data-token-cell")),
        x: Number(read("cx")),
        y: Number(read("cy")),
      };
    },
  );
}

/** A frame without its tokens. They are painted last, over everything. */
export function getMarkupWithoutTokens(markup: string): string {
  const start = markup.indexOf("<g data-tokens");
  return start < 0 ? markup : `${markup.slice(0, start)}</g></svg>`;
}

/** The box of the result grid with this index, as the boxes are laid out. */
export function getResultBox({
  index,
  input,
}: Readonly<{ index: number; input: Input }>): {
  left: number;
  top: number;
  right: number;
  bottom: number;
} {
  const { columns, rows } = input.grid;
  const left = 450 + ((index % columns) * 420) / columns;
  const top = 164 + (Math.floor(index / columns) * 300) / rows;
  return { left, top, right: left + 420 / columns, bottom: top + 300 / rows };
}
