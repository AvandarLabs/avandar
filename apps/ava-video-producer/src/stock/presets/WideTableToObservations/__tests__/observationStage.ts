import { propEq } from "@avandar/utils";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { WideTableToObservations } from "../WideTableToObservations";
import { DEFAULT_INPUT, fixtures } from "../WideTableToObservations.fixtures";
import { inputSchema, type Input } from "../WideTableToObservations.schema";

/** Draws the preset under every theme its tests use. */
export const observationStage = makeCardStage<Input>({
  presetId: "wide-table-to-observations",
  Preset: WideTableToObservations,
  inputSchema,
  typeSteps: ["3xs", "md", "xl", "2xl"],
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

/** An input with these values, by subject and then by measure. */
function _withValues({
  input = DEFAULT_INPUT,
  values,
}: Readonly<{
  input?: Input;
  values: ReadonlyArray<ReadonlyArray<number | null>>;
}>): Input {
  return {
    ...input,
    subjects: input.subjects.map((subject, subjectIndex) => {
      return {
        ...subject,
        values: input.measures.map(({ id }, measureIndex) => {
          return { measureId: id, value: values[subjectIndex][measureIndex] };
        }),
      };
    }),
  };
}

const ALL_MISSING = [
  [null, null],
  [null, null],
];
const TWO_UNITS = _withValues({
  input: {
    ...DEFAULT_INPUT,
    measures: [
      { id: "doses", label: "Doses given", unit: "doses" },
      { id: "boxes", label: "Cold boxes", unit: "boxes" },
    ],
  },
  values: [
    [0, null],
    [null, 6],
  ],
});

/** Inputs by the story each one tells. */
export const OBSERVATION_INPUTS = {
  default: DEFAULT_INPUT,
  minimum: _getFixture("minimum"),
  dense: _getFixture("dense"),
  changed: _getFixture("changed"),
  /** The missing cell is left out, and marks show where. */
  omitGuidesOn: { ...DEFAULT_INPUT, missingPolicy: "omit-with-ledger" },
  /** Two units, one true zero and two missing cells that keep their rows. */
  unitsAndZero: {
    ...TWO_UNITS,
    subjects: [
      TWO_UNITS.subjects[0],
      {
        ...TWO_UNITS.subjects[1],
        values: [...TWO_UNITS.subjects[1].values].reverse(),
      },
    ],
  },
  unitsAndZeroOmitted: { ...TWO_UNITS, missingPolicy: "omit-with-ledger" },
  /** Nothing remains but the heads of the result. */
  allMissingOmitted: {
    ..._withValues({ values: ALL_MISSING }),
    missingPolicy: "omit-with-ledger",
  },
  allMissingKept: _withValues({ values: ALL_MISSING }),
  /** The first cell already has no row, so the result stays empty longer. */
  firstMissingOmitted: {
    ..._withValues({
      values: [
        [null, 8],
        [5, 3],
      ],
    }),
    missingPolicy: "omit-with-ledger",
  },
  keptGuidesOff: { ...DEFAULT_INPUT, showSourceGuides: false },
  /** Labels that people write, as long as the schema lets them be. */
  longWords: {
    ..._withValues({
      input: {
        ...DEFAULT_INPUT,
        measures: [
          { id: "reached", label: "Households reached", unit: "households" },
          { id: "doses", label: "Doses administered", unit: "doses/person" },
        ],
        subjects: DEFAULT_INPUT.subjects.map((subject, index) => {
          const label = ["Riverside North", "Hillcrest District"][index];
          return { ...subject, label };
        }),
      },
      values: [
        [10000, -1234.5],
        [0, null],
      ],
    }),
    missingPolicy: "retain-missing-row",
  },
  /** The widest words with figures as long as a number can be written. */
  longNumbers: _withValues({
    input: _getFixture("dense"),
    values: [
      [-9876.54321098765, 1.23456789012345e-7],
      [null, -1234.567890123456],
    ],
  }),
  /** Short names over long figures, so that figures decide the widths. */
  longFigures: _withValues({
    input: {
      ...DEFAULT_INPUT,
      measures: [
        { id: "x", label: "X", unit: "u" },
        { id: "y", label: "Y", unit: "v" },
      ],
      subjects: DEFAULT_INPUT.subjects.map((subject, index) => {
        return { ...subject, label: ["A", "B"][index] };
      }),
    },
    values: [
      [-9876.54321098765, -5432.10987654321],
      [null, -1234.56789012345],
    ],
  }),
} satisfies Record<string, Input>;

/** The name of one of the inputs above. */
export type InputName = keyof typeof OBSERVATION_INPUTS;

/** The first and the last frame of each cell's turn. */
export const TURNS: ReadonlyArray<{ from: number; last: number }> = [
  { from: 57, last: 69 },
  { from: 70, last: 83 },
  { from: 84, last: 96 },
  { from: 97, last: 110 },
];

/** What one cell of the wide table has to become, read from the input. */
export type ExpectedCell = {
  /** The places of its subject and its measure. */
  key: string;
  /** The IDs its row carries. */
  observation: string;
  /** Its small place number. */
  place: string;
  subject: string;
  measure: string;
  value: string;
  unit: string;
  isMissing: boolean;
  isOmitted: boolean;
};

/** The four cells in the order they become rows: by measure, then subject. */
export function getExpectedCells(input: Readonly<Input>): ExpectedCell[] {
  return input.measures.flatMap((measure, measureIndex) => {
    return input.subjects.map((subject, subjectIndex) => {
      const { value } = subject.values.find(propEq("measureId", measure.id))!;
      const isMissing = value === null;
      return {
        key: `${subjectIndex}:${measureIndex}`,
        observation: `${subject.id}:${measure.id}`,
        place: `${subjectIndex + 1}/${measureIndex + 1}`,
        subject: subject.label,
        measure: measure.label,
        value: isMissing ? "Missing" : String(value),
        unit: measure.unit,
        isMissing,
        isOmitted: isMissing && input.missingPolicy === "omit-with-ledger",
      };
    });
  });
}

/** What the line about the missing cells has to say. */
export function getExpectedCountLine(input: Readonly<Input>): string {
  const cells = getExpectedCells(input);
  const omitted = cells.filter(({ isOmitted }) => {
    return isOmitted;
  }).length;
  const missing = cells.filter(({ isMissing }) => {
    return isMissing;
  }).length;
  return `Missing cells: ${missing - omitted} kept · ${omitted} omitted`;
}

/** The themes that videos are made in. */
export const BUILT_IN_THEMES = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
];

/** Classic and the themes with the slowest, quickest and wildest motion. */
export const FEW_THEMES = [
  "classic",
  "slowest-everything",
  "fast-tempo",
  "zero-tempo-and-stagger",
  "anticipating-entrance",
  "reversing-reveal",
];

/** Every input with its name, for tests that go through all of them. */
export function getAllInputs(): Array<{ name: InputName; input: Input }> {
  return Object.entries(OBSERVATION_INPUTS).map(([name, input]) => {
    return { name: name as InputName, input: input as Input };
  });
}
