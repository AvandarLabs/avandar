import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import {
  getUnion,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawService,
  getServiceInk,
  SERVICE_INPUTS,
  serviceStage,
} from "./serviceStage";
import type { Input } from "../ServiceablePanelSwap.schema";

type Shot = { input?: Input; frame: number; themeName?: string };
type Point = { x: number; y: number };

const { timingThemes, makeElement } = serviceStage;
/** The upper edge of the case's opening, which a part has left when below. */
const CASE_BOTTOM = 379;

/** The box around the ink with a data attribute, which has to be there. */
function _getBox(
  shot: Readonly<Shot & Readonly<{ name: string; value?: string }>>,
): Box {
  const box = getUnion(getServiceInk(shot));
  assert.ok(box, `${shot.name} ${shot.value} f${shot.frame}`);
  return box;
}

function _getTargetId({
  input = SERVICE_INPUTS.default,
}: Readonly<Shot>): string {
  return input.replacement.targetModuleId;
}

/** The outer edge of the part that is replaced. */
function _getOld(shot: Readonly<Shot>): Box {
  return _getBox({ ...shot, name: "data-module", value: _getTargetId(shot) });
}

/** The outer edge of the part that takes its place. */
function _getNew(shot: Readonly<Shot>): Box {
  return _getBox({ ...shot, name: "data-replacement" });
}

/** The two leaves of the latch, or both ends of a latch in one piece. */
function _getLatch(shot: Readonly<Shot>): Box[] {
  return getServiceInk({ ...shot, name: "data-service-latch" });
}

/** The middle of the hands that hold something. */
function _getHands(shot: Readonly<Shot>): Point[] {
  return getServiceInk({ ...shot, name: "data-service-hand" }).map((ink) => {
    return { x: (ink.left + ink.right) / 2, y: (ink.top + ink.bottom) / 2 };
  });
}

/** Whether one of the hands touches a box, up to the width of a line. */
function _isHolding(
  shot: Readonly<Shot & Readonly<{ boxes: Box[] }>>,
): boolean {
  const reach = 2;
  return _getHands(shot).some(({ x, y }) => {
    return shot.boxes.some(({ left, top, right, bottom }) => {
      return (
        x >= left - reach &&
        x <= right + reach &&
        y >= top - reach &&
        y <= bottom + reach
      );
    });
  });
}

function _countWords({
  label,
  ...shot
}: Readonly<Shot & { label: string }>): number {
  return getDrawnStockPaintFromMarkup(drawService(shot)).texts.filter(
    propEq("label", label),
  ).length;
}

test("the latch opens on f43 with a hand on it, while the old part stays inside", () => {
  timingThemes.forEach((themeName) => {
    const closed = _getLatch({ frame: 0, themeName });
    [12, 31, 42, 42.75].forEach((frame) => {
      assert.deepEqual(_getLatch({ frame, themeName }), closed, themeName);
    });
    assert.notDeepEqual(_getLatch({ frame: 43, themeName }), closed, themeName);
    getQuarterFrames({ from: 42, to: 55 }).forEach((frame) => {
      const boxes = _getLatch({ frame, themeName });
      const where = `${themeName} f${frame}`;
      assert.ok(_isHolding({ frame, themeName, boxes }), where);
    });
    const open = _getLatch({ frame: 55, themeName });
    [56, 63, 63.75, 80, 100, 127, 127.75].forEach((frame) => {
      assert.deepEqual(_getLatch({ frame, themeName }), open, themeName);
    });
    const inside = _getOld({ frame: 0, themeName });
    assert.deepEqual(_getOld({ frame: 63.75, themeName }), inside, themeName);
    assert.ok(inside.bottom < CASE_BOTTOM);
  });
});

test("the opening under the old part is free once the latch is open", () => {
  Object.values(SERVICE_INPUTS).forEach((input) => {
    const part = _getOld({ input, frame: 55 });
    const way = { ...part, top: part.bottom, bottom: 400 };
    const blocks = [
      ..._getLatch({ input, frame: 55 }),
      ...getServiceInk({ input, frame: 55, name: "data-case-wall" }),
    ].filter((ink) => {
      return isOverlapping(ink, way);
    });
    assert.deepEqual(blocks, []);
    const shut = _getLatch({ input, frame: 0 }).filter((ink) => {
      return isOverlapping(ink, way);
    });
    assert.ok(shut.length > 0);
  });
});

test("the old part leaves f64 to f80 and stands in its place from f90", () => {
  timingThemes.forEach((themeName) => {
    (["default", "changed", "fourLast"] as const).forEach((name) => {
      const input = SERVICE_INPUTS[name];
      const getOld = (frame: number) => {
        return _getOld({ input, frame, themeName });
      };
      const inside = getOld(63.75);
      assert.notDeepEqual(getOld(64), inside, themeName);
      getQuarterFrames({ from: 64, to: 79.75 }).forEach((frame) => {
        assert.equal(getOld(frame).left, inside.left, `${themeName} f${frame}`);
      });
      assert.ok(getOld(80).top > CASE_BOTTOM, `${themeName} ${name}`);
      const place = getOld(90);
      assert.ok(place.left < 60);
      [91, 110, 146, 165].forEach((frame) => {
        assert.deepEqual(getOld(frame), place, `${themeName} f${frame}`);
      });
    });
  });
});

test("the slot is empty from f80 until the new part comes up", () => {
  timingThemes.forEach((themeName) => {
    const slot = _getOld({ frame: 0, themeName });
    [80, 86, 93, 100, 101.75].forEach((frame) => {
      const shot = { frame, themeName };
      const parts = [_getOld(shot), _getNew(shot)];
      const hands = _getHands(shot).map(({ x, y }) => {
        return { left: x, right: x + 1, top: y, bottom: y + 1 };
      });
      [...parts, ...hands].forEach((box) => {
        assert.ok(!isOverlapping(box, slot), `${themeName} f${frame}`);
      });
    });
  });
});

test("the new part sets out on f102, comes up the same axis and sits on f127", () => {
  timingThemes.forEach((themeName) => {
    (["default", "changed", "fourLast"] as const).forEach((name) => {
      const input = SERVICE_INPUTS[name];
      const getNew = (frame: number) => {
        return _getNew({ input, frame, themeName });
      };
      const waiting = getNew(0);
      [31, 80, 95, 101.75].forEach((frame) => {
        assert.deepEqual(getNew(frame), waiting, `${themeName} f${frame}`);
      });
      assert.notDeepEqual(getNew(102), waiting, themeName);
      const slot = _getOld({ input, frame: 0, themeName });
      getQuarterFrames({ from: 102, to: 127 }).forEach((frame) => {
        const { left, top } = getNew(frame);
        const isOnAxis = Math.abs(left - slot.left) < 1e-6;
        assert.ok(isOnAxis || top > CASE_BOTTOM, `${themeName} f${frame}`);
      });
      const seated = getNew(127);
      ["left", "right", "top", "bottom"].forEach((side) => {
        const edge = side as keyof Box;
        assert.ok(Math.abs(seated[edge] - slot[edge]) < 1e-6, themeName);
      });
      assert.deepEqual(getNew(165), seated);
    });
  });
});

test("the latch shuts from f128 to f139 with a hand on it", () => {
  timingThemes.forEach((themeName) => {
    const open = _getLatch({ frame: 127.75, themeName });
    const closed = _getLatch({ frame: 0, themeName });
    assert.notDeepEqual(_getLatch({ frame: 128, themeName }), open, themeName);
    getQuarterFrames({ from: 128, to: 142 }).forEach((frame) => {
      const boxes = _getLatch({ frame, themeName });
      const where = `${themeName} f${frame}`;
      assert.ok(_isHolding({ frame, themeName, boxes }), where);
    });
    [139, 146, 165].forEach((frame) => {
      assert.deepEqual(_getLatch({ frame, themeName }), closed, themeName);
    });
  });
});

test("a hand is on whichever part moves", () => {
  timingThemes.forEach((themeName) => {
    (["default", "fourLast"] as const).forEach((name) => {
      const input = SERVICE_INPUTS[name];
      getQuarterFrames({ from: 63, to: 90 }).forEach((frame) => {
        const shot = { input, frame, themeName };
        const where = `${themeName} ${name} f${frame}`;
        assert.ok(_isHolding({ ...shot, boxes: [_getOld(shot)] }), where);
      });
      getQuarterFrames({ from: 101, to: 127 }).forEach((frame) => {
        const shot = { input, frame, themeName };
        const where = `${themeName} ${name} f${frame}`;
        assert.ok(_isHolding({ ...shot, boxes: [_getNew(shot)] }), where);
      });
    });
  });
});

test("the worker walks from one part to the other without a jump", () => {
  Object.values(SERVICE_INPUTS).forEach((input) => {
    const boxes = getQuarterFrames({ from: 30, to: 146 }).map((frame) => {
      return _getBox({ input, frame, name: "data-worker-body" });
    });
    const steps = boxes.slice(1).map((box, index) => {
      const { left, top } = boxes[index];
      return Math.hypot(box.left - left, box.top - top);
    });
    // A walk across the whole stage is the fastest thing it does.
    assert.ok(Math.max(...steps) < 40, `${Math.max(...steps)}`);
    steps.forEach((step, index) => {
      const followingStep = steps[index + 1];
      if (followingStep === 0 && step > 0) {
        assert.ok(step <= 1.5 * steps[index - 1] + 0.5, `${index} ${step}`);
      }
    });
  });
});

test("the worker has two arms on every frame, each from one shoulder", () => {
  Array.from({ length: 180 }, (_, frame) => {
    return frame;
  }).forEach((frame) => {
    const ink = getServiceInk({ frame, name: "data-service-arm" });
    const sides = new Set(
      ink.map(({ data }) => {
        return data["data-service-arm"];
      }),
    );
    assert.deepEqual([...sides].sort(), ["left", "right"], `f${frame}`);
    assert.doesNotMatch(
      drawService({ frame }),
      /M-10 5 L0 0|M0 0 L10 5/,
      `f${frame}`,
    );
  });
});

test("the change words come whole on f146, one of them under the old part", () => {
  const { changed, removed } = SERVICE_INPUTS.default.labels;
  timingThemes.forEach((themeName) => {
    [changed, removed].forEach((label) => {
      [12, 117, 140, 145.75].forEach((frame) => {
        assert.equal(_countWords({ label, frame, themeName }), 0, themeName);
      });
      assert.equal(_countWords({ label, frame: 146, themeName }), 1, themeName);
    });
    const { texts } = getDrawnStockPaintFromMarkup(
      drawService({ frame: 146, themeName }),
    );
    texts.forEach(({ label, lines }) => {
      lines.forEach(({ opacity = 1, fillOpacity = 1 }) => {
        assert.ok(opacity * fillOpacity >= 0.9, `${themeName} ${label}`);
      });
    });
    const caption = texts.find(({ label }) => {
      return label === removed;
    });
    const old = _getOld({ frame: 146, themeName });
    assert.ok(caption);
    assert.ok(Math.abs(caption.left - old.left) < 6, themeName);
    assert.ok(caption.bottom > old.bottom);
    assert.equal(
      drawService({ frame: 146, themeName }),
      drawService({ frame: 165, themeName }),
    );
  });
});

test("without its guide only the dashed guide is gone", () => {
  const { noGuide } = SERVICE_INPUTS;
  [0, 50, 95, 110, 150].forEach((frame) => {
    const listOthers = (input: Input) => {
      return getServiceInk({ input, frame, name: "data-service-scene" })
        .filter(({ data }) => {
          return data["data-connector-guide"] === undefined;
        })
        .map((ink) => {
          return JSON.stringify(ink);
        });
    };
    const others = listOthers(noGuide);
    assert.ok(others.length > 10);
    assert.deepEqual(others, listOthers(SERVICE_INPUTS.default));
    const name = "data-connector-guide";
    assert.deepEqual(getServiceInk({ input: noGuide, frame, name }), []);
  });
  assert.ok(getServiceInk({ frame: 20, name: "data-connector-guide" })[0]);
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 42, 128, 60, 101, 12, 146, 95, 80, 179, 0, 115];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: SERVICE_INPUTS.default });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
