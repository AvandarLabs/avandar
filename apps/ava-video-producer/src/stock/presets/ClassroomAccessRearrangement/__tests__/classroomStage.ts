import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  getUnion,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { ClassroomAccessRearrangement } from "../ClassroomAccessRearrangement";
import {
  changedInput,
  DEFAULT_INPUT,
  denseInput,
  minimumInput,
} from "../ClassroomAccessRearrangement.fixtures";
import {
  inputSchema,
  type Input,
} from "../ClassroomAccessRearrangement.schema";
import type { Word } from "../../GroupedValuePicker/__tests__/listWordClashes";
import type {
  Box,
  Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

type Point = { x: number; y: number };
type Learners = Input["learners"];

/** Draws the preset under every theme its tests use. */
export const classroomStage = makeCardStage<Input>({
  presetId: "classroom-access-rearrangement",
  Preset: ClassroomAccessRearrangement,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "2xl"],
});

const [approach, table, print] = DEFAULT_INPUT.adaptations;

/** Learners who all walk, but for the one at an index that uses wheels. */
export function makeLearners({
  numLearners,
  wheeledIndex,
}: Readonly<{ numLearners: number; wheeledIndex?: number }>): Learners {
  return Array.from({ length: numLearners }, (_, index) => {
    return {
      id: `learner-${index + 1}`,
      label: `Learner ${"ABCDEF"[index]}`,
      movementIcon: index === wheeledIndex ? "wheeled" : "walking",
    };
  });
}

/** An input with every authored text at its longest, in one character. */
export function makeLongest({
  input,
  letter,
}: Readonly<{ input: Input; letter: string }>): Input {
  return {
    ...input,
    learners: input.learners.map((learner) => {
      return { ...learner, label: letter.repeat(16) };
    }),
    adaptations: input.adaptations.map((adaptation) => {
      return { ...adaptation, label: letter.repeat(28) };
    }),
    activity: { label: letter.repeat(28), boardText: letter.repeat(36) },
    phaseLabels: { before: letter.repeat(28), after: letter.repeat(28) },
    caption: letter.repeat(56),
  };
}

/** Inputs by what each one shows. */
export const CLASSROOM_INPUTS = {
  /** Four learners, the first on wheels, every adaptation, the circle. */
  default: DEFAULT_INPUT,
  /** Two learners and nothing but the clear approach. */
  minimum: minimumInput,
  /** Six learners, three of them on wheels, and the longest words. */
  dense: denseInput,
  /**
   * The same six learners with long words that every font has. No theme can
   * set 56 of the widest letters apart and keep the caption on its one line.
   */
  crowded: {
    ...makeLongest({ input: denseInput, letter: "W" }),
    caption: `${"Wave ".repeat(11)}W`,
  },
  /** The wheeled learner fourth, the horseshoe, no trace. */
  changed: changedInput,
  /** The default in the other layout, with its trace. */
  wheeledFirstHorseshoe: { ...DEFAULT_INPUT, resolvedLayout: "open-horseshoe" },
  /** Nobody on wheels, so the first of the roster leads. */
  twoWalkers: {
    ...minimumInput,
    learners: makeLearners({ numLearners: 2 }),
    showApproachTrace: true,
  },
  /** The wheeled learner stands last, on the far side of the entrance. */
  wheeledLastOfSix: {
    ...DEFAULT_INPUT,
    learners: makeLearners({ numLearners: 6, wheeledIndex: 5 }),
    resolvedLayout: "open-horseshoe",
  },
  /** The table keeps its angle, the board gets its large print. */
  printOnly: { ...DEFAULT_INPUT, adaptations: [approach, print] },
  /** The table turns, the board stays as it is. */
  tableOnly: { ...DEFAULT_INPUT, adaptations: [approach, table] },
  /** The default without the ink of its trace. */
  noTrace: { ...DEFAULT_INPUT, showApproachTrace: false },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const CLASSROOM_INPUT_NAMES = Object.keys(
  CLASSROOM_INPUTS,
) as ReadonlyArray<keyof typeof CLASSROOM_INPUTS>;

/** Every group size, focus learner, layout and table a room can have. */
export const EVERY_ROOM: Array<{ name: string; input: Input }> = [
  2, 3, 4, 5, 6,
].flatMap((numLearners) => {
  return Array.from({ length: numLearners }).flatMap((_, wheeledIndex) => {
    return (["shared-circle", "open-horseshoe"] as const).flatMap(
      (resolvedLayout) => {
        return [DEFAULT_INPUT, changedInput].map(({ adaptations }) => {
          const learners = makeLearners({ numLearners, wheeledIndex });
          return {
            name: `${resolvedLayout} ${wheeledIndex + 1} of ${numLearners}, ${adaptations.length} changes`,
            input: { ...DEFAULT_INPUT, learners, adaptations, resolvedLayout },
          };
        });
      },
    );
  });
});

/** One frame, of the default input under Classic unless named. */
export type Shot = {
  frame: number;
  input?: Input;
  themeName?: string;
};

/** Draws one frame. */
export function drawClassroom({
  input = DEFAULT_INPUT,
  ...shot
}: Readonly<Shot>): string {
  return classroomStage.draw({ input, ...shot });
}

/** Everything a frame paints under one mark, or under one of its values. */
export function getMarkedInk({
  ink,
  name,
  value,
}: Readonly<{ ink: readonly Ink[]; name: string; value?: string }>): Ink[] {
  return ink.filter(({ data }) => {
    return value === undefined
      ? data[name] !== undefined
      : data[name] === value;
  });
}

/**
 * A frame with its table straight. No words stand on the table, and what reads
 * words from a frame knows no turned shapes.
 */
export function getStraightMarkup(markup: string): string {
  return markup.replace(
    /(data-shared-table="[^"]*" transform="translate\([^)]*\)) rotate\([^)]*\)/,
    "$1",
  );
}

/** The texts of a frame as they are painted, lines and opacity included. */
export function listDrawnTexts(shot: Readonly<Shot>): DrawnText[] {
  return getDrawnStockPaintFromMarkup(getStraightMarkup(drawClassroom(shot)))
    .texts;
}

/** The words of a frame. */
export function listTexts(shot: Readonly<Shot>): string[] {
  return listDrawnTexts(shot).map(({ label }) => {
    return label;
  });
}

/** One learner as a frame paints them. */
export type DrawnLearner = {
  id: string;
  /** Where the figure's shoulder is, from which its route is measured. */
  at: Point;
  /** The boxes around the lines of the figure and around its number. */
  pieces: Box[];
  number: Word;
};

const LEARNER =
  /data-classroom-learner="([^"]*)" data-mobility="[^"]*" transform="translate\(([-\d.e]+) ([-\d.e]+)\)"/g;
/** The names stand right of the room, with the numbers in front of them. */
const ROSTER_LEFT = 720;

/** Every learner of a frame with their number, in the order of the roster. */
export function listLearners(markup: string): DrawnLearner[] {
  const ink = getMarkedInk({
    ink: getPaintedInkFromMarkup(markup),
    name: "data-classroom-learner",
  });
  const words = getWordsFromMarkup(getStraightMarkup(markup)).filter(
    ({ left }) => {
      return left < ROSTER_LEFT;
    },
  );
  return [...markup.matchAll(LEARNER)].map(([, id, x, y], index) => {
    const number = words.find(({ label }) => {
      return label === String(index + 1);
    });
    assert.ok(number, `no number on ${id}`);
    const figure = getMarkedInk({
      ink,
      name: "data-classroom-learner",
      value: id,
    });
    return {
      id,
      at: { x: Number(x), y: Number(y) },
      pieces: [...figure, number],
      number,
    };
  });
}

/** The box around a learner and their number. */
export function getLearnerBox({ pieces }: DrawnLearner): Box {
  return getUnion(pieces)!;
}

/** Where everybody is, whatever else a frame paints. */
export function listStandings(markup: string): Array<{ at: Point; box: Box }> {
  return listLearners(markup).map((learner) => {
    return { at: learner.at, box: getLearnerBox(learner) };
  });
}

/** The boxes of the desks of a frame, line widths included. */
export function listDesks(markup: string): Box[] {
  const ink = getMarkedInk({
    ink: getPaintedInkFromMarkup(markup),
    name: "data-desk",
  });
  return ["0", "1", "2", "3"].map((value) => {
    const desk = getUnion(getMarkedInk({ ink, name: "data-desk", value }));
    assert.ok(desk, `no desk ${value}`);
    return desk;
  });
}

/** The corners of the table of a frame where they are, line included. */
export function getTableCorners(markup: string): Point[] {
  const [, x, y, angle] =
    markup.match(
      /data-shared-table="[^"]*" transform="translate\(([-\d.]+) ([-\d.]+)\) rotate\(([-\d.e]+)\)"/,
    ) ?? [];
  const ink = getUnion(
    getMarkedInk({
      ink: getPaintedInkFromMarkup(markup),
      name: "data-shared-table",
    }),
  );
  assert.ok(ink, "no table");
  const radians = (Number(angle) * Math.PI) / 180;
  const [cosine, sine] = [Math.cos(radians), Math.sin(radians)];
  return [
    { x: ink.left, y: ink.top },
    { x: ink.right, y: ink.top },
    { x: ink.right, y: ink.bottom },
    { x: ink.left, y: ink.bottom },
  ].map((corner) => {
    const across = corner.x - Number(x);
    const down = corner.y - Number(y);
    return {
      x: Number(x) + across * cosine - down * sine,
      y: Number(y) + across * sine + down * cosine,
    };
  });
}

/** Larger than this both ways is the floor itself and not its outline. */
const SMALLEST_FLOOR = 200;

/** The pieces of the line around the floor of the activity. */
export function listFloorLines(markup: string): Ink[] {
  return getMarkedInk({
    ink: getPaintedInkFromMarkup(markup),
    name: "data-common-activity",
  }).filter(({ left, top, right, bottom }) => {
    return right - left < SMALLEST_FLOOR || bottom - top < SMALLEST_FLOOR;
  });
}

/** Where the line along the upper edge of the floor is interrupted. */
export function getOpening(
  markup: string,
): { left: number; right: number } | undefined {
  const lines = listFloorLines(markup);
  const top = Math.min(...lines.map(prop("top")));
  const spans = lines
    .filter((line) => {
      return line.top < top + 6;
    })
    .sort((one, other) => {
      return one.left - other.left;
    });
  const { gap } = spans.slice(1).reduce<{
    reached: number;
    gap: { left: number; right: number } | undefined;
  }>(
    ({ reached, gap: found }, { left, right }) => {
      return {
        reached: Math.max(reached, right),
        gap: left > reached + 0.5 ? { left: reached, right: left } : found,
      };
    },
    { reached: spans[0].right, gap: undefined },
  );
  return gap;
}

/** The learner the approach is shown for. */
export function getFocusId({ learners }: Input): string {
  const wheeled = learners.find(({ movementIcon }) => {
    return movementIcon === "wheeled";
  });
  return (wheeled ?? learners[0]).id;
}
