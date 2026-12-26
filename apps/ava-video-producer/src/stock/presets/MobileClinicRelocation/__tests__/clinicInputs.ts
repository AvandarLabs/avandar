import {
  bookingLabelInputs,
  boundaryLabelInputs,
  changedInput,
  DEFAULT_INPUT,
  fixtures,
} from "../MobileClinicRelocation.fixtures";
import type { Input } from "../MobileClinicRelocation.schema";

const [, { input: MINIMUM }, { input: DENSE }, , { input: TOGGLED }] = fixtures;

type Place = { x: number; y: number };

/** People in order, each with the position of their slot or without one. */
function _makePeople({
  slots,
  makeLabel = (index) => {
    return `Person ${index + 1}`;
  },
}: Readonly<{
  slots: ReadonlyArray<number | null>;
  makeLabel?: (index: number) => string;
}>): Input["people"] {
  return slots.map((slot, index) => {
    return {
      id: `person ${index}`,
      label: makeLabel(index),
      slotId: slot === null ? null : `slot ${slot}`,
    };
  });
}

function _makeSlots({
  numSlots,
  makeLabel = (index) => {
    return `Slot ${index + 1}`;
  },
}: Readonly<{
  numSlots: number;
  makeLabel?: (index: number) => string;
}>): Input["slots"] {
  return Array.from({ length: numSlots }, (_, index) => {
    return { id: `slot ${index}`, label: makeLabel(index) };
  });
}

/** Two sites with the longest names, set down anywhere on the map. */
export function makeInputWithSites([first, second]: readonly [
  Place,
  Place,
]): Input {
  return {
    ...DEFAULT_INPUT,
    sites: [
      { id: "from", label: "Northern district depot", ...first },
      { id: "to", label: "Riverside community hall", ...second },
    ].map((site) => {
      return { ...site, label: site.label.slice(0, 22) };
    }),
  };
}

/** Every text at its longest, broken in one place. */
function _makeInputWithText(
  makeText: (options: Readonly<{ length: number; index: number }>) => string,
): Input {
  const { copy } = DENSE;
  return {
    ...DENSE,
    sceneLabel: makeText({ length: 40, index: 0 }),
    sites: DENSE.sites.map((site, index) => {
      return { ...site, label: makeText({ length: 22, index }) };
    }),
    slots: DENSE.slots.map((slot, index) => {
      return { ...slot, label: makeText({ length: 14, index }) };
    }),
    people: DENSE.people.map((person, index) => {
      return { ...person, label: makeText({ length: 16, index }) };
    }),
    copy: Object.fromEntries(
      Object.keys(copy).map((key, index) => {
        return [key, makeText({ length: 42, index })];
      }),
    ) as Input["copy"],
  };
}

/** The letters a text ends in, so that no two of one kind are the same. */
const ENDINGS = "WMOQGDCN";

const LOWEST = { x: 0.15, y: 0.85 };
const HIGHEST = { x: 0.85, y: 0.15 };

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: DEFAULT_INPUT,
  changed: changedInput,
  minimum: MINIMUM,
  dense: DENSE,
  toggled: TOGGLED,
  "globe-default": { ...DEFAULT_INPUT, view: "globe-to-local" },
  "no-ledger": { ...DEFAULT_INPUT, showSlotLedger: false },
  "long-characters": boundaryLabelInputs[0],
  "long-characters-reversed": boundaryLabelInputs[1],
  "rotated-characters": bookingLabelInputs[3],
  "rotated-letters": bookingLabelInputs[13],
  "rotated-words": {
    ...makeInputWithSites([HIGHEST, LOWEST]),
    slots: _makeSlots({ numSlots: 6 }),
    people: _makePeople({ slots: [3, 4, null, 5, 0, null, 1, 2] }),
  },
  /** One booking, in the last slot, and the most people without one. */
  "last-slot-only": {
    ...DEFAULT_INPUT,
    slots: _makeSlots({ numSlots: 6 }),
    people: _makePeople({
      slots: [null, null, null, null, 5, null, null, null],
    }),
  },
  /** The most rows a roster can have, in the longest names. */
  "most-rows": {
    ...DENSE,
    people: DENSE.people.map((person, index) => {
      return { ...person, slotId: index < 4 ? person.slotId : null };
    }),
  },
  "nobody-booked": {
    ...DENSE,
    people: DENSE.people.map((person) => {
      return { ...person, slotId: null };
    }),
  },
  "at-signs": _makeInputWithText(({ length, index }) => {
    return `${"@".repeat(length - 1)}${ENDINGS[index]}`;
  }),
  /** A short word in front of a long one takes the most lines. */
  "short-then-long": _makeInputWithText(({ length, index }) => {
    return `${ENDINGS[index]} ${"@".repeat(length - 2)}`;
  }),
  /** Words that hang low, stand high and take five lines of a total. */
  "tall-words": _makeInputWithText(({ length, index }) => {
    return `${ENDINGS[index]}jgpqyj$ gjWpq@Wy WWgj$WWy Wjgpq$WW `
      .repeat(2)
      .slice(0, length)
      .trim();
  }),
  "empty-ids": {
    ...DEFAULT_INPUT,
    slots: DEFAULT_INPUT.slots.map((slot, index) => {
      return { ...slot, id: index === 1 ? "" : slot.id };
    }),
    people: [
      { id: "", label: "Person A", slotId: null },
      { id: "b", label: "Person B", slotId: "" },
    ],
  },
} satisfies Record<string, Input>;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

/** The letters that a name is widest in. */
export const WIDE_LETTERS = ["W", "@"];

/** Two sites named in one letter, as wide as names get. */
export function makeInputWithWideNames({
  route,
  letter,
}: Readonly<{ route: readonly [Place, Place]; letter: string }>): Input {
  const input = makeInputWithSites(route);
  return {
    ...input,
    sites: input.sites.map((site, index) => {
      return { ...site, label: `${letter.repeat(21)}${ENDINGS[index]}` };
    }),
  };
}

/**
 * Level and almost level roads as short as they may be, from the top of the
 * map to its foot, in both directions.
 */
export const LEVEL_ROUTES: Array<readonly [Readonly<Place>, Readonly<Place>]> =
  [0.15, 0.3, 0.5, 0.7, 0.79, 0.81, 0.85].flatMap((y) => {
    return [0, 0.03, 0.049, 0.06]
      .filter((climb) => {
        return y + climb <= 0.85;
      })
      .flatMap((climb) => {
        const length = Math.sqrt(0.16 - climb ** 2) + 1e-6;
        return [0.15, 0.44].flatMap((x) => {
          const left = { x, y };
          const right = { x: x + length, y: y + climb };
          return [[left, right] as const, [right, left] as const];
        });
      });
  });

const EDGES = [0.15, 0.85];

/** Every two corners of the map, in both directions, and routes on an edge. */
export const ROUTES: Array<readonly [Readonly<Place>, Readonly<Place>]> = [
  ...EDGES.flatMap((x) => {
    return EDGES.flatMap((y) => {
      return EDGES.flatMap((otherX) => {
        return EDGES.map((otherY) => {
          return [
            { x, y },
            { x: otherX, y: otherY },
          ] as const;
        });
      });
    });
  }).filter(([first, second]) => {
    return first.x !== second.x || first.y !== second.y;
  }),
  // As close as two sites may be, side by side, almost side by side and one
  // over the other.
  ...(
    [
      [
        { x: 0.15, y: 0.5 },
        { x: 0.55, y: 0.5 },
      ],
      [
        { x: 0.44, y: 0.62 },
        { x: 0.84, y: 0.65 },
      ],
      [
        { x: 0.29, y: 0.5 },
        { x: 0.7, y: 0.5 },
      ],
      [
        { x: 0.5, y: 0.29 },
        { x: 0.5, y: 0.7 },
      ],
    ] as const
  ).flatMap(([first, second]) => {
    return [[first, second] as const, [second, first] as const];
  }),
];

/** Whether a theme's font has every character of an input. */
export function isDrawable({
  themeName,
  inputName,
}: Readonly<{ themeName: string; inputName: InputName }>): boolean {
  const isMeasured = /studio/.test(themeName);
  const hasCharacters = /-characters/.test(inputName);
  return !(isMeasured && hasCharacters);
}
