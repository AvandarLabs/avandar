import assert from "node:assert/strict";
import test from "node:test";
import { fixtures } from "../ComponentMaterialReturn.fixtures";
import {
  drawMaterial,
  getHand,
  getMarkedBox,
  listParts,
  MATERIAL_INPUTS,
} from "./materialStage";
import type { Input } from "../ComponentMaterialReturn.schema";

type Route = Input["parts"][number]["route"];

/** What moves on one frame of the picture. */
type OperatorOnFrame = {
  frame: number;
  hand: { x: number; y: number };
  /** The middle of the figure behind the bench. */
  body: number;
  /** The part in the hand has moved since the frame before. */
  isCarrying: boolean;
};

const {
  default: usual,
  dense,
  allRepaired,
  fourAssembled,
  extremeMasses,
} = MATERIAL_INPUTS;
/** From the frame before the operator sets out to the first one at rest. */
const WORKING = Array.from({ length: 87 }, (_, index) => {
  return 24 + index;
});
/** The most parts in one zone that are drawn large. */
const MOST_LARGE_PARTS = 4;
/**
 * How far sideways the operator may get from one frame to the next. Nine
 * parts leave a frame and a half for the way back to the tray, which is up to
 * 212 long.
 */
const LONGEST_STEP = { large: 135, small: 165 };
/** The same while a part is in the hand, for the eye has to follow it. */
const LONGEST_CARRY = { large: 115, small: 100 };

/** An input whose returned parts take the named routes. */
function _makeRouted({
  input,
  routes,
}: Readonly<{ input: Input; routes: readonly Route[] }>): Input {
  return {
    ...input,
    parts: input.parts.map((part, index) => {
      return { ...part, route: routes[index] };
    }),
  };
}

/** Everything an author can start from, and every input the tests add. */
const NAMED_INPUTS: ReadonlyArray<Readonly<{ name: string; input: Input }>> = [
  ...fixtures.map(({ id, input }) => {
    return { name: id, input };
  }),
  { name: "four assembled", input: fourAssembled },
  { name: "extreme masses", input: extremeMasses },
];

/**
 * Mixes with the longest ways there are: from the farther column of the tray
 * to the farther bin, and from there to the parts from outside.
 */
const LONG_WAYS: ReadonlyArray<
  Readonly<{ name: string; input: Input; limit: number }>
> = [
  {
    name: "three assembled, the last one recycled",
    input: _makeRouted({
      input: usual,
      routes: ["repair", "reuse", "reuse", "recycle"],
    }),
    limit: 155,
  },
  {
    name: "six parts, the last one recycled",
    input: _makeRouted({
      input: dense,
      routes: ["repair", "residue", "repair", "repair", "reuse", "recycle"],
    }),
    limit: 180,
  },
];

function _isLarge({ parts, replacementInputs }: Input): boolean {
  const numAssembled =
    replacementInputs.length +
    parts.filter(({ route }) => {
      return route === "reuse" || route === "repair";
    }).length;
  return Math.max(parts.length, numAssembled) <= MOST_LARGE_PARTS;
}

/** Follows the operator from frame to frame. */
function _listFrames({
  input,
  themeName,
}: Readonly<{ input: Input; themeName?: string }>): OperatorOnFrame[] {
  const shots = WORKING.map((frame) => {
    const markup = drawMaterial({ frame, input, themeName });
    const body = getMarkedBox({ markup, name: "data-operator-body" });
    assert.ok(body, `f${frame} has no operator`);
    return {
      frame,
      parts: listParts(markup),
      hand: getHand(markup),
      body: (body.left + body.right) / 2,
    };
  });
  return shots.map(({ parts, ...shot }, index) => {
    const before = shots[Math.max(0, index - 1)].parts;
    return {
      ...shot,
      isCarrying: parts.some(({ left, top }, part) => {
        return (
          Math.hypot(left - before[part].left, top - before[part].top) > 0.01
        );
      }),
    };
  });
}

/** The longest way sideways between two frames next to each other. */
function _getLongestStep({
  states,
  isCarrying,
}: Readonly<{ states: readonly OperatorOnFrame[]; isCarrying?: boolean }>): {
  length: number;
  frame: number;
} {
  return states.slice(1).reduce(
    (longest, state, index) => {
      const before = states[index];
      const length = Math.max(
        Math.abs(state.hand.x - before.hand.x),
        Math.abs(state.body - before.body),
      );
      const isCounted =
        isCarrying === undefined || state.isCarrying === isCarrying;
      return isCounted && length > longest.length
        ? { length, frame: state.frame }
        : longest;
    },
    { length: 0, frame: 0 },
  );
}

const NAMED_FRAMES = NAMED_INPUTS.map(({ name, input }) => {
  return { name, input, states: _listFrames({ input }) };
});

test("the operator walks to every place and never jumps there", () => {
  NAMED_FRAMES.forEach(({ name, input, states }) => {
    const size = _isLarge(input) ? "large" : "small";
    const { length, frame } = _getLongestStep({ states });
    assert.ok(length > 0, `${name}: nobody moves`);
    assert.ok(
      length <= LONGEST_STEP[size],
      `${name}: ${Math.round(length)} units before f${frame}`,
    );
  });
});

test("a carried part can be followed on every way it takes", () => {
  NAMED_FRAMES.forEach(({ name, input, states }) => {
    const size = _isLarge(input) ? "large" : "small";
    const { length, frame } = _getLongestStep({ states, isCarrying: true });
    assert.ok(
      length <= LONGEST_CARRY[size],
      `${name}: ${Math.round(length)} units before f${frame}`,
    );
  });
});

test("the operator walks where the longest ways follow each other, too", () => {
  LONG_WAYS.forEach(({ name, input, limit }) => {
    const states = _listFrames({ input });
    const { length, frame } = _getLongestStep({ states });
    const where = `${name}: ${Math.round(length)} units before f${frame}`;
    assert.ok(length <= limit, where);
  });
});

test("no curve of a theme makes the empty hand jump", () => {
  [
    "avandar",
    "reversing-travel",
    "overshooting-travel",
    "anticipating-travel",
  ].forEach((themeName) => {
    [usual, allRepaired].forEach((input) => {
      const states = _listFrames({ input, themeName });
      const size = _isLarge(input) ? "large" : "small";
      const { length, frame } = _getLongestStep({ states, isCarrying: false });
      assert.ok(
        length <= LONGEST_STEP[size],
        `${themeName}: ${Math.round(length)} units before f${frame}`,
      );
    });
  });
});
