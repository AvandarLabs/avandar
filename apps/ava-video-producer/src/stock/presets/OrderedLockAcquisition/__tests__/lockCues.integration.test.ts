import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import {
  getUnion,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawLock,
  getLockInk,
  LOCK_INPUTS,
  lockStage,
  type LockShot,
} from "./lockStage";

const { timingThemes, makeElement } = lockStage;

/** The height of a key on its tray, and beside the strip of each operation. */
const HEIGHTS = { tray: 100, operations: [235, 435] };

type Place = "tray" | "between" | "first" | "second";

/** Where a key is painted, by the turn of the operation it is beside. */
function _getPlace({
  resourceIndex,
  input = LOCK_INPUTS.default,
  ...shot
}: Readonly<LockShot & Readonly<{ resourceIndex: number }>>): Place {
  const value = input.resources[resourceIndex].id;
  const keys = getLockInk({ input, ...shot, name: "data-lock-key", value });
  const box = getUnion(keys);
  assert.ok(box, `${value} f${shot.frame}`);
  const y = (box.top + box.bottom) / 2;
  const isAt = (height: number): boolean => {
    return Math.abs(y - height) < 0.01;
  };
  if (isAt(HEIGHTS.tray)) {
    return "tray";
  }
  const operation = input.operations.find((_operation, index) => {
    return isAt(HEIGHTS.operations[index]);
  });
  if (!operation) {
    return "between";
  }
  return operation.id === input.firstOperationId ? "first" : "second";
}

function _getPlaces(shot: Readonly<LockShot>): Place[] {
  return [0, 1].map((resourceIndex) => {
    return _getPlace({ ...shot, resourceIndex });
  });
}

/** The tiles of one strip from left to right. */
function _getStrip({
  operationIndex,
  input = LOCK_INPUTS.default,
  ...shot
}: Readonly<LockShot & Readonly<{ operationIndex: number }>>): Array<
  Box & { id: string }
> {
  const { id: value } = input.operations[operationIndex];
  const ink = getLockInk({
    input,
    ...shot,
    name: "data-request-operation",
    value,
  });
  return input.resources
    .map(({ id }) => {
      const box = getUnion(
        ink.filter(({ data }) => {
          return data["data-request-resource"] === id;
        }),
      );
      assert.ok(box);
      return { id, ...box };
    })
    .sort((one, other) => {
      return one.left - other.left;
    });
}

function _getOrder(shot: Parameters<typeof _getStrip>[0]): string[] {
  return _getStrip(shot).map(({ id }) => {
    return id;
  });
}

function _hasLabel({
  label,
  ...shot
}: Readonly<LockShot & { label: string }>): boolean {
  return getDrawnStockPaintFromMarkup(drawLock(shot)).texts.some(
    propEq("label", label),
  );
}

const INPUTS = [
  LOCK_INPUTS.default,
  LOCK_INPUTS.secondLeads,
  LOCK_INPUTS.changed,
];

test("both keys lie on their trays until f92, and the guides are gone at f53", () => {
  timingThemes.forEach((themeName) => {
    [12, 44, 53, 75, 89, 91.75].forEach((frame) => {
      const places = _getPlaces({ frame, themeName });
      assert.deepEqual(places, ["tray", "tray"], `${themeName} f${frame}`);
    });
    const getReaches = (frame: number) => {
      return getLockInk({ frame, themeName, name: "data-reach" });
    };
    assert.ok(getReaches(12).length > 0);
    assert.deepEqual(getReaches(44), getReaches(12), themeName);
    assert.ok(getReaches(47)[0].opacity < getReaches(44)[0].opacity);
    assert.deepEqual(getReaches(53), [], themeName);
  });
});

test("the strips ask in opposite orders until f61 and in one order from f85", () => {
  timingThemes.forEach((themeName) => {
    INPUTS.forEach((input) => {
      [12, 44, 52.75, 61].forEach((frame) => {
        [0, 1].forEach((operationIndex) => {
          assert.deepEqual(
            _getOrder({ input, frame, themeName, operationIndex }),
            input.operations[operationIndex].requestedIds,
            `${themeName} f${frame}`,
          );
        });
      });
      const canonical = input.resources.map(({ id }) => {
        return id;
      });
      const settled = [0, 1].map((operationIndex) => {
        return _getStrip({ input, frame: 85, themeName, operationIndex });
      });
      settled.forEach((strip) => {
        assert.deepEqual(
          strip.map(({ id }) => {
            return id;
          }),
          canonical,
        );
        assert.ok(Math.abs(strip[0].top - strip[1].top) < 4, themeName);
      });
      const [upper, lower] = settled;
      upper.forEach((tile, index) => {
        assert.ok(Math.abs(tile.left - lower[index].left) < 4);
        assert.ok(Math.abs(tile.top + 200 - lower[index].top) < 4);
      });
      [89, 120, 165].forEach((frame) => {
        [0, 1].forEach((operationIndex) => {
          assert.deepEqual(
            _getStrip({ input, frame, themeName, operationIndex }),
            settled[operationIndex],
            `${themeName} f${frame}`,
          );
        });
      });
    });
  });
});

test("the tile that is out of order leaves its row on f53 and is clear at f61", () => {
  timingThemes.forEach((themeName) => {
    const getTops = (frame: number): number[] => {
      return _getStrip({ frame, themeName, operationIndex: 1 }).map(
        ({ top }) => {
          return top;
        },
      );
    };
    assert.deepEqual(getTops(52.75), getTops(12), themeName);
    assert.notDeepEqual(getTops(53), getTops(12), themeName);
    const [resting, lifted] = _getStrip({
      frame: 61,
      themeName,
      operationIndex: 1,
    });
    assert.ok(lifted.bottom < resting.top, themeName);
  });
});

test("each operation takes the first key, then the second, and returns both", () => {
  const expected: Array<[number, Place[]]> = [
    [91.75, ["tray", "tray"]],
    [96, ["first", "tray"]],
    [101.75, ["first", "tray"]],
    [106, ["first", "first"]],
    [111.75, ["first", "first"]],
    [116, ["tray", "first"]],
    [116.75, ["tray", "first"]],
    [121, ["tray", "tray"]],
    [123.75, ["tray", "tray"]],
    [128, ["second", "tray"]],
    [133.75, ["second", "tray"]],
    [138, ["second", "second"]],
    [146.75, ["second", "second"]],
    [151, ["tray", "second"]],
    [151.75, ["tray", "second"]],
    [156, ["tray", "tray"]],
    [165, ["tray", "tray"]],
  ];
  timingThemes.forEach((themeName) => {
    INPUTS.forEach((input) => {
      expected.forEach(([frame, places]) => {
        assert.deepEqual(
          _getPlaces({ input, frame, themeName }),
          places,
          `${themeName} f${frame}`,
        );
      });
    });
  });
});

test("a key sets out on its own cue", () => {
  const cues = [
    { resourceIndex: 0, frames: [92, 112, 124, 147] },
    { resourceIndex: 1, frames: [102, 117, 134, 152] },
  ];
  timingThemes.forEach((themeName) => {
    cues.forEach(({ resourceIndex, frames }) => {
      const value = LOCK_INPUTS.default.resources[resourceIndex].id;
      const getBox = (frame: number) => {
        const name = "data-lock-key";
        return getUnion(getLockInk({ frame, themeName, name, value }));
      };
      frames.forEach((frame) => {
        const where = `${themeName} ${value} f${frame}`;
        assert.deepEqual(getBox(frame - 0.25), getBox(frame - 1), where);
        assert.notDeepEqual(getBox(frame), getBox(frame - 1), where);
      });
    });
  });
});

test("every frame has two keys, and never keys of two owners at once", () => {
  timingThemes.forEach((themeName) => {
    getQuarterFrames({ from: 88, to: 160 }).forEach((frame) => {
      const markup = drawLock({ frame, themeName });
      const owners = [
        ...markup.matchAll(/data-lock-key="[^"]*" data-key-owner="([^"]*)"/g),
      ].map(([, owner]) => {
        return owner;
      });
      assert.equal(owners.length, 2, `${themeName} f${frame}`);
      assert.ok(new Set(owners.filter(Boolean)).size < 2, `f${frame}`);
      const places = _getPlaces({ frame, themeName });
      places.forEach((place, index) => {
        assert.equal(place === "tray", owners[index] === "", `f${frame}`);
      });
    });
  });
});

test("the words change on f157, when both keys lie on their trays", () => {
  const { before, after } = LOCK_INPUTS.default.copy;
  timingThemes.forEach((themeName) => {
    [12, 140, 156, 156.75].forEach((frame) => {
      assert.ok(_hasLabel({ label: before, frame, themeName }));
      assert.ok(!_hasLabel({ label: after, frame, themeName }));
    });
    assert.ok(_hasLabel({ label: after, frame: 157, themeName }));
    assert.ok(!_hasLabel({ label: before, frame: 157, themeName }));
    getDrawnStockPaintFromMarkup(
      drawLock({ frame: 157, themeName }),
    ).texts.forEach(({ label, lines }) => {
      lines.forEach(({ opacity = 1, fillOpacity = 1 }) => {
        assert.ok(opacity * fillOpacity >= 0.9, `${themeName} ${label}`);
      });
    });
    assert.equal(
      drawLock({ frame: 157, themeName }),
      drawLock({ frame: 167, themeName }),
    );
  });
});

test("the list of the first order stays as it was asked for, or is left out", () => {
  const getLists = (shot: Readonly<LockShot>): string[] => {
    return [...drawLock(shot).matchAll(/data-original-order="([^"]*)"/g)].map(
      ([, order]) => {
        return order;
      },
    );
  };
  [12, 89, 150].forEach((frame) => {
    assert.deepEqual(getLists({ frame }), ["a,b", "b,a"]);
    const input = LOCK_INPUTS.orderOff;
    assert.deepEqual(getLists({ input, frame }), []);
    const listOthers = (shot: Readonly<LockShot>): string[] => {
      return getLockInk({ ...shot, name: "data-canonical-order" }).map(
        (ink) => {
          return JSON.stringify(ink);
        },
      );
    };
    assert.deepEqual(listOthers({ input, frame }), listOthers({ frame }));
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [157, 44, 128, 70, 101, 12, 156, 85, 53, 179, 0, 115];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: LOCK_INPUTS.default });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
