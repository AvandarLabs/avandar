import assert from "node:assert/strict";
import test from "node:test";
import {
  getDistance,
  getPaintedInkFromMarkup,
  getUnion,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawMaterial,
  getHand,
  getMarkedInk,
  listParts,
  MATERIAL_INPUT_NAMES,
  MATERIAL_INPUTS,
} from "./materialStage";
import type {
  Box,
  Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import type { DrawnPart } from "./materialStage";
import { prop } from "@avandar/utils";

type Sweep = { input: keyof typeof MATERIAL_INPUTS; themeName: string };

/** What a frame paints that matters for a part on its way. */
type State = {
  frame: number;
  parts: DrawnPart[];
  hand: { x: number; y: number };
  handBox: Box;
  /** The part that has moved since the frame before. */
  moving: DrawnPart | undefined;
  carrier: Ink[];
  obstacles: Ink[];
};

const ROUTING = getQuarterFrames({ from: 24, to: 112 });
/** What stands on the bench. */
const OBSTACLES = [
  "data-returned-shell",
  "data-returned-lid",
  "data-repair-cradle",
  "data-zone",
  "data-output-shell",
];
/** Every shape of line on boards of both sizes, and every unusual curve. */
const SWEEPS: readonly Sweep[] = [
  ...["classic", "wildest-lines", "thickest-lines"].flatMap((themeName) => {
    return (
      ["default", "allRepaired", "allResidue", "fourAssembled"] as const
    ).map((input) => {
      return { themeName, input };
    });
  }),
  ...["reversing-travel", "overshooting-travel", "anticipating-travel"].flatMap(
    (themeName) => {
      return (["allRepaired", "changed"] as const).map((input) => {
        return { themeName, input };
      });
    },
  ),
];

function _getStep({
  from,
  to,
}: Readonly<{ from: DrawnPart; to: DrawnPart }>): number {
  return Math.hypot(to.left - from.left, to.top - from.top);
}

/** Reads one input on every quarter of a frame while parts are moved. */
function _sweep({ input, themeName }: Readonly<Sweep>): State[] {
  const shots = ROUTING.map((frame) => {
    const shot = { frame, input: MATERIAL_INPUTS[input], themeName };
    const markup = drawMaterial(shot);
    const ink = getPaintedInkFromMarkup(markup);
    return {
      frame,
      parts: listParts(markup),
      hand: getHand(markup),
      handBox: getUnion(getMarkedInk({ ink, name: "data-hand" }))!,
      carrier: getMarkedInk({ ink, name: "data-operator" }),
      obstacles: OBSTACLES.flatMap((name) => {
        return getMarkedInk({ ink, name });
      }),
    };
  });
  return shots.map((shot, index) => {
    const before = shots[Math.max(0, index - 1)].parts;
    const moved = shot.parts.filter((part) => {
      return _getStep({ from: before[part.index], to: part }) > 0.01;
    });
    const where = `${themeName} ${input} f${shot.frame}`;
    assert.ok(moved.length <= 1, `${where} moves two parts`);
    return { ...shot, moving: moved[0] };
  });
}

const sweeps = SWEEPS.map((sweep) => {
  return { ...sweep, states: _sweep(sweep) };
});

/** Looks at every frame of every sweep. */
function _forEachState(
  check: (options: { state: State; where: string }) => void,
): void {
  sweeps.forEach(({ input, themeName, states }) => {
    states.forEach((state) => {
      const where = `${themeName} ${input} f${state.frame}`;
      check({ state, where });
    });
  });
}

test("a part only moves in the hand that carries it", () => {
  _forEachState(({ state: { moving, hand }, where }) => {
    if (moving) {
      const { left, right, top } = moving;
      const reach = Math.hypot(hand.x - (left + right) / 2, hand.y - top);
      assert.ok(reach <= 2, `${where} hand is ${reach} off`);
    }
  });
});

test("every part is moved once it has its turn, and only then", () => {
  sweeps.forEach(({ input, themeName, states }) => {
    const order = states
      .flatMap(({ moving }) => {
        return moving ? [moving.index] : [];
      })
      .filter((index, step, indices) => {
        return step === 0 || index !== indices[step - 1];
      });
    assert.deepEqual(
      order,
      states[0].parts.map(prop("index")),
      `${themeName} ${input}`,
    );
  });
});

test("a carried part runs into no other part", () => {
  _forEachState(({ state: { moving, parts }, where }) => {
    parts.forEach((part) => {
      const isOther = moving && part.index !== moving.index;
      assert.ok(!isOther || !isOverlapping(part, moving), where);
    });
  });
});

test("a carried part runs into nothing that stands on the bench", () => {
  _forEachState(({ state: { moving, obstacles }, where }) => {
    assert.ok(obstacles.length > 0, `${where} has no bench`);
    obstacles.forEach((obstacle) => {
      assert.ok(
        !moving || !isOverlapping(moving, obstacle),
        `${where} ${JSON.stringify(obstacle.data)}`,
      );
    });
  });
});

test("the arm covers no part other than the one it holds", () => {
  _forEachState(({ state: { carrier, handBox, moving, parts }, where }) => {
    assert.ok(carrier.length > 0, `${where} has no operator`);
    parts.forEach((part) => {
      const isHeld =
        moving?.index === part.index || getDistance(handBox, part) < 1;
      carrier.forEach((piece) => {
        const { index } = part;
        assert.ok(isHeld || !isOverlapping(piece, part), `${where} ${index}`);
      });
    });
  });
});

test("every part keeps its number, its mass and its size on the way", () => {
  MATERIAL_INPUT_NAMES.forEach((name) => {
    const input = MATERIAL_INPUTS[name];
    const items = [...input.parts, ...input.replacementInputs];
    const first = listParts(drawMaterial({ frame: 0, input }));
    ROUTING.filter((frame) => {
      return Number.isInteger(frame);
    }).forEach((frame) => {
      const parts = listParts(drawMaterial({ frame, input }));
      assert.deepEqual(
        parts.map(({ id, mass }) => {
          return { id, massKg: mass };
        }),
        items.map(({ id, massKg }) => {
          return { id, massKg };
        }),
      );
      parts.forEach((part, index) => {
        const { left, right, top, bottom } = first[index];
        const growth = Math.max(
          Math.abs(part.right - part.left - (right - left)),
          Math.abs(part.bottom - part.top - (bottom - top)),
        );
        assert.ok(growth < 0.01, `${name} f${frame} part ${index + 1}`);
      });
    });
  });
});
