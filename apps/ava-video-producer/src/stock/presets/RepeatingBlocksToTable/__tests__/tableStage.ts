import { propEq } from "@avandar/utils";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { RepeatingBlocksToTable } from "../RepeatingBlocksToTable";
import { DEFAULT_INPUT, fixtures } from "../RepeatingBlocksToTable.fixtures";
import { inputSchema, type Input } from "../RepeatingBlocksToTable.schema";

/** Draws the preset under every theme its tests use. */
export const tableStage = makeCardStage<Input>({
  presetId: "repeating-blocks-to-table",
  Preset: RepeatingBlocksToTable,
  inputSchema,
  typeSteps: ["3xs", "xs", "xl", "2xl"],
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

function _makeBlock({
  id,
  heading,
  texts,
}: Readonly<{
  id: string;
  heading: string;
  texts: Record<string, string | null>;
}>): Input["blocks"][number] {
  return {
    id,
    heading,
    cells: Object.entries(texts).map(([fieldId, text]) => {
      return { fieldId, text };
    }),
  };
}

const THREE_FIELDS = [
  { id: "action", label: "Action" },
  { id: "need", label: "Need" },
  { id: "crew", label: "Crew" },
];

const WEST = _makeBlock({
  id: "one",
  heading: "Site West",
  texts: { crew: "Team 2", action: "Repair tap", need: "Spare seal" },
});
const EAST = _makeBlock({
  id: "two",
  heading: "Site East",
  texts: { action: "Check pump", crew: "Team 5", need: null },
});
const NORTH = _makeBlock({
  id: "three",
  heading: "Site North",
  texts: { need: "Pipe clamp", crew: null, action: "Seal joint" },
});

/** Inputs by the story each one tells. */
export const TABLE_INPUTS = {
  default: DEFAULT_INPUT,
  minimum: _getFixture("minimum"),
  dense: _getFixture("dense"),
  changed: _getFixture("changed"),
  /** West's action is the one thing that nobody stated. */
  shiftedMissing: {
    ...DEFAULT_INPUT,
    blocks: [
      _makeBlock({
        id: "one",
        heading: "Site West",
        texts: { action: null, need: "Spare seal" },
      }),
      _makeBlock({
        id: "two",
        heading: "Site East",
        texts: { action: "Check pump", need: "Spare hose" },
      }),
    ],
  },
  /** Only the cells are in another order. */
  cellsReversed: {
    ...DEFAULT_INPUT,
    blocks: DEFAULT_INPUT.blocks.map((block) => {
      return { ...block, cells: [...block.cells].reverse() };
    }),
  },
  twoByThree: {
    ...DEFAULT_INPUT,
    fields: THREE_FIELDS,
    blocks: [WEST, EAST],
  },
  threeByThree: {
    ...DEFAULT_INPUT,
    fields: THREE_FIELDS,
    blocks: [WEST, EAST, NORTH],
  },
  /** Three sections with two fields, the second of them without a word. */
  silentSection: {
    ...DEFAULT_INPUT,
    blocks: [
      DEFAULT_INPUT.blocks[0],
      _makeBlock({
        id: "two",
        heading: "Site East",
        texts: { action: null, need: null },
      }),
      _makeBlock({
        id: "three",
        heading: "Site North",
        texts: { action: "Seal joint", need: "Pipe clamp" },
      }),
    ],
  },
  sameNames: {
    ...DEFAULT_INPUT,
    blocks: DEFAULT_INPUT.blocks.map((block) => {
      return { ...block, heading: "Site West" };
    }),
  },
  /** The dense input with every other cell unsaid, as wide as words get. */
  denseMissing: {
    ..._getFixture("dense"),
    blocks: _getFixture("dense").blocks.map((block, blockIndex) => {
      return {
        ...block,
        cells: block.cells.map((cell, cellIndex) => {
          const isMissing = (blockIndex + cellIndex) % 2 === 0;
          return { ...cell, text: isMissing ? null : cell.text };
        }),
      };
    }),
  },
} satisfies Record<string, Input>;

/** The inputs whose values move from their line to their cell. */
export const TRAVELING_INPUTS = [
  "default",
  "changed",
  "shiftedMissing",
  "cellsReversed",
  "twoByThree",
  "threeByThree",
  "silentSection",
  "sameNames",
] as const;

/** The first and the last frame of each section's turn. */
export function getTurns({ blocks }: Readonly<Input>): Array<{
  from: number;
  last: number;
}> {
  return blocks.length === 2
    ? [
        { from: 56, last: 77 },
        { from: 78, last: 99 },
      ]
    : [
        { from: 56, last: 69 },
        { from: 70, last: 84 },
        { from: 85, last: 99 },
      ];
}

/** Classic and the themes with the slowest, quickest and wildest motion. */
export const FEW_THEMES = [
  "classic",
  "slowest-everything",
  "fast-tempo",
  "zero-tempo-and-stagger",
  "overshooting-travel",
  "anticipating-travel",
  "anticipating-reveal",
];

/** What a cell has to say once its section had its turn. */
export function getExpectedCells({
  input,
  numDone,
}: Readonly<{ input: Input; numDone: number }>): Record<string, string> {
  return Object.fromEntries(
    input.blocks.flatMap((block, blockIndex) => {
      return input.fields.map(({ id }) => {
        const { text } = block.cells.find(({ fieldId }) => {
          return fieldId === id;
        })!;
        const said = text ?? input.missingLabel;
        return [`${block.id}:${id}`, blockIndex < numDone ? said : ""];
      });
    }),
  );
}

/** The themes that videos are made in. */
export const BUILT_IN_THEMES = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
];
