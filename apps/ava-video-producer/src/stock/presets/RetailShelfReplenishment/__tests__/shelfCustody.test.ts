import assert from "node:assert/strict";
import test from "node:test";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { DEFAULT_INPUT } from "../RetailShelfReplenishment.fixtures";
import { readShelfFrame, type ShelfFrame } from "./readShelfFrame";
import {
  getIncomingIds,
  getSelectedIds,
  getShelfInput,
  SHELF_INPUTS,
  SHELF_STAGE,
} from "./shelfStage";
import type { Input } from "../RetailShelfReplenishment.schema";

/** First frame of each load: grip there, land 3 later, let go 4 later. */
const LOADS = [53, 58, 63, 68, 73, 78];
/** First frame of each pick: lift 1 later, land 5 later, let go 6 later. */
const PICKS = [91, 99, 107];
/** Themes whose curves run back, overshoot or hurry a move the most. */
const MOVING_THEMES = [
  "classic",
  "avandar",
  "slow-tempo",
  "fast-tempo",
  "zero-tempo",
  "wide-stagger",
  "slowest-everything",
  "reversing-travel",
  "overshooting-travel",
  "anticipating-travel",
];

function _read(options: {
  input: Input;
  frame: number;
  themeName?: string;
}): ShelfFrame {
  return readShelfFrame(SHELF_STAGE.draw(options));
}

function _getOwner({
  drawn,
  id,
}: Readonly<{ drawn: ShelfFrame; id: string }>): string {
  const units = drawn.units.filter((unit) => {
    return unit.id === id;
  });
  assert.equal(units.length, 1, `${id} is drawn once`);
  return units[0].owner;
}

function _countByGood({
  drawn: { units },
  owner,
}: Readonly<{ drawn: ShelfFrame; owner: string }>): Record<string, number> {
  return units
    .filter((unit) => {
      return unit.owner === owner;
    })
    .reduce<Record<string, number>>((counts, unit) => {
      const good = unit.id.split(":")[0];
      return { ...counts, [good]: (counts[good] ?? 0) + 1 };
    }, {});
}

test("the default shelf holds 3 grain and 2 beans before the first pick", () => {
  const settled = _read({ input: DEFAULT_INPUT, frame: 84 });
  assert.deepEqual(_countByGood({ drawn: settled, owner: "shelf" }), {
    grain: 3,
    beans: 2,
  });
  assert.deepEqual(_countByGood({ drawn: settled, owner: "trolley" }), {});
  assert.deepEqual(_countByGood({ drawn: settled, owner: "basket" }), {});
});

test("the default hold shows 2 grain and 1 bean, and the first of each in the basket", () => {
  [116, 150].forEach((frame) => {
    const drawn = _read({ input: DEFAULT_INPUT, frame });
    assert.deepEqual(_countByGood({ drawn, owner: "shelf" }), {
      grain: 2,
      beans: 1,
    });
    assert.deepEqual(
      drawn.units
        .filter((unit) => {
          return unit.owner === "basket";
        })
        .map((unit) => {
          return unit.id;
        }),
      ["grain:0", "beans:0"],
    );
  });
});

test("grain that nobody chooses keeps all three units", () => {
  const input = getShelfInput("grain-unselected");
  const hold = _read({ input, frame: 150 });
  assert.deepEqual(_countByGood({ drawn: hold, owner: "shelf" }), {
    grain: 3,
    beans: 1,
  });
  assert.deepEqual(_countByGood({ drawn: hold, owner: "basket" }), {
    beans: 1,
  });
});

/** One unit of an input under a theme. */
type UnitOptions = { input: Input; themeName: string; id: string };

/** Who has a unit at some frames, counted from the frame it is gripped on. */
function _getOwnersFromGrip({
  grip,
  offsets,
  id,
  ...options
}: Readonly<UnitOptions & { grip: number; offsets: number[] }>): string[] {
  return offsets.map((offset) => {
    const drawn = _read({ ...options, frame: grip + offset });
    return _getOwner({ drawn, id });
  });
}

/** Checks one frame of a unit that is in a hand, or about to leave it. */
function _assertHeld({
  id,
  role,
  frame,
  ...options
}: Readonly<
  UnitOptions & { role: "retailer" | "shopper"; frame: number }
>): void {
  const drawn = _read({ ...options, frame });
  const unit = drawn.units.find((candidate) => {
    return candidate.id === id;
  });
  assert.ok(unit, id);
  const { hand } = drawn[role];
  // A unit is 24 wide and 28 high around its middle.
  const gap = Math.hypot(
    Math.max(0, Math.abs(hand.x - unit.x) - 12),
    Math.max(0, Math.abs(hand.y - unit.y) - 14),
  );
  assert.ok(gap <= 2, `${id} is ${gap} away at f${frame}`);
}

MOVING_THEMES.forEach((themeName) => {
  test(`each unit changes hands only at its lift and its landing under ${themeName}`, () => {
    SHELF_INPUTS.forEach(({ id: name, input }) => {
      getIncomingIds(input).forEach((id, index) => {
        const offsets = [-0.25, 0, 2.75, 3];
        const grip = LOADS[index];
        assert.deepEqual(
          _getOwnersFromGrip({ input, themeName, id, grip, offsets }),
          ["trolley", "retailer-hand", "retailer-hand", "shelf"],
          `${name}: ${id}`,
        );
      });
      getSelectedIds(input).forEach((id, index) => {
        const offsets = [0.75, 1, 4.75, 5];
        const grip = PICKS[index];
        assert.deepEqual(
          _getOwnersFromGrip({ input, themeName, id, grip, offsets }),
          ["shelf", "shopper-hand", "shopper-hand", "basket"],
          `${name}: ${id}`,
        );
      });
    });
  });
});

MOVING_THEMES.forEach((themeName) => {
  test(`a unit is within 2 units of its hand from grip to release under ${themeName}`, () => {
    SHELF_INPUTS.forEach(({ input }) => {
      getIncomingIds(input).forEach((id, index) => {
        const grip = LOADS[index];
        getQuarterFrames({ from: grip, to: grip + 4 }).forEach((frame) => {
          _assertHeld({ input, themeName, id, role: "retailer", frame });
        });
      });
      getSelectedIds(input).forEach((id, index) => {
        const grip = PICKS[index];
        getQuarterFrames({ from: grip, to: grip + 6 }).forEach((frame) => {
          _assertHeld({ input, themeName, id, role: "shopper", frame });
        });
      });
    });
  });
});

MOVING_THEMES.forEach((themeName) => {
  test(`both people keep their feet on one line and never jump under ${themeName}`, () => {
    ["default", "concentrated", "changed"].forEach((name) => {
      const input = getShelfInput(name);
      const frames = getQuarterFrames({ from: 12, to: 168 });
      const drawn = frames.map((frame) => {
        return _read({ input, frame, themeName });
      });
      (["retailer", "shopper"] as const).forEach((role) => {
        drawn.forEach((frame, index) => {
          const at = `${name}: ${role} at f${frames[index]}`;
          assert.equal(frame[role].feetY, drawn[0].retailer.feetY, at);
          const previous = drawn[Math.max(0, index - 1)][role].shoulder.x;
          const step = Math.abs(frame[role].shoulder.x - previous);
          assert.ok(step <= 20, `${at} moved ${step} in a quarter frame`);
        });
      });
    });
  });
});

test("an arm reaches no further than 1.6 times its person's size, or 2.1 times for three rows", () => {
  SHELF_INPUTS.forEach(({ id: name, input }) => {
    getQuarterFrames({ from: 14, to: 168 }).forEach((frame) => {
      const drawn = _read({ input, frame });
      (["retailer", "shopper"] as const).forEach((role) => {
        const { shoulder, hand } = drawn[role];
        const reach = Math.hypot(hand.x - shoulder.x, hand.y - shoulder.y);
        const most = (input.goods.length === 3 ? 2.1 : 1.6) * drawn[role].size;
        assert.ok(reach <= most, `${name}: ${role} ${reach} at f${frame}`);
      });
    });
  });
});

test("the printed count changes by one at each contact, and only there", () => {
  SHELF_INPUTS.filter(({ input }) => {
    return input.showQuantityLabels;
  }).forEach(({ id: name, input }) => {
    const getTotal = (frame: number): number => {
      return [
        ...SHELF_STAGE.draw({ input, frame }).matchAll(
          /<text data-quantity="[^"]*"[^>]*>([^<]*)<\/text>/g,
        ),
      ].reduce((sum, [, count]) => {
        return sum + Number(count);
      }, 0);
    };
    const changes = getQuarterFrames({ from: 12, to: 168 }).flatMap((frame) => {
      const change = getTotal(frame) - getTotal(frame - 0.25);
      return change === 0 ? [] : [[frame, change]];
    });
    assert.deepEqual(
      changes,
      [
        ...getIncomingIds(input).map((_, index) => {
          return [LOADS[index] + 3, 1];
        }),
        ...getSelectedIds(input).map((_, index) => {
          return [PICKS[index] + 1, -1];
        }),
      ],
      name,
    );
  });
});

test("shelf custody is the same with the labels and the slip hidden", () => {
  const input = getShelfInput("concentrated");
  const hidden = { ...input, showQuantityLabels: false, showOrderSlip: false };
  getQuarterFrames({ from: 50, to: 118 }).forEach((frame) => {
    assert.deepEqual(
      _read({ input: hidden, frame }).units,
      _read({ input, frame }).units,
      `f${frame}`,
    );
  });
});

test("the carrier leaves at f32 and stands still from f52", () => {
  MOVING_THEMES.forEach((themeName) => {
    const at = (frame: number): number => {
      return _read({ input: DEFAULT_INPUT, frame, themeName }).carrierX;
    };
    assert.equal(at(32), at(12), themeName);
    assert.ok(at(33) < at(32), themeName);
    assert.ok(at(51.75) > at(52), themeName);
    assert.equal(at(52), at(168), themeName);
    const steps = getQuarterFrames({ from: 32.25, to: 52 }).map((frame) => {
      return at(frame - 0.25) - at(frame);
    });
    assert.ok(Math.min(...steps) >= 0, `${themeName}: it rolls back`);
    const [before, last] = steps.slice(-2);
    assert.ok(last <= 1.5 * before, `${themeName}: ${last} after ${before}`);
  });
});

SHELF_STAGE.themeNames.forEach((themeName) => {
  test(`the result stands still from f116 to the loop fade under ${themeName}`, () => {
    const input = getShelfInput("concentrated");
    const result = SHELF_STAGE.draw({ input, frame: 116, themeName });
    assert.doesNotMatch(result, /NaN|Infinity/);
    [120.25, 149.75, 150, 167.75].forEach((frame) => {
      assert.equal(
        SHELF_STAGE.draw({ input, frame, themeName }),
        result,
        `f${frame}`,
      );
    });
  });
});
