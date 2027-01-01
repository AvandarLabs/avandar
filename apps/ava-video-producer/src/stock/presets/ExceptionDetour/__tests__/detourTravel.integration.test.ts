/** Cues, the case's travel, its name and contact under every theme. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getHandDrawnInkFromMarkup } from "../../../primitives/SteadyShape/__tests__/getHandDrawnInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { DEFAULT_INPUT } from "../ExceptionDetour.fixtures";
import {
  draw,
  getInputNames,
  getPart,
  getWords,
  INPUTS,
  makeElement,
  readFrame,
  themeNames,
  type DetourFrame,
} from "./detourStage";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

const { caseLabel, exception, pathLabels, rule } = DEFAULT_INPUT;

/** Frames already read, for the rules that look at the same ones. */
const READ = new Map<string, DetourFrame>();

function _read({
  frame,
  themeName,
}: Readonly<{ frame: number; themeName: string }>): DetourFrame {
  const key = `${themeName} ${frame}`;
  const read =
    READ.get(key) ?? readFrame({ frame, themeName, input: DEFAULT_INPUT });
  READ.set(key, read);
  return read;
}

/** Whole frames of a step, and quarter frames around its ends. */
function _getStepFrames({
  from,
  to,
}: Readonly<{ from: number; to: number }>): number[] {
  const whole = Array.from({ length: to - from + 1 }, (_, index) => {
    return from + index;
  });
  const edges = [from, to].flatMap((frame) => {
    return [frame - 0.75, frame - 0.5, frame - 0.25, frame + 0.25, frame + 0.5];
  });
  return [...whole, ...edges]
    .filter((frame) => {
      return frame >= from && frame <= to;
    })
    .sort((first, second) => {
      return first - second;
    });
}

function _getOpacities({
  frame,
  themeName,
  label,
}: Readonly<{ frame: number; themeName: string; label: string }>) {
  return getWords(_read({ frame, themeName }))
    .filter(propEq("label", label))
    .map(({ opacity }) => {
      return opacity;
    });
}

themeNames.forEach((themeName) => {
  test(`the case is seated and still while the exception is read under ${themeName}`, () => {
    getQuarterFrames({ from: 52, to: 73.75 }).forEach((frame) => {
      const { marker, traceEnd } = _read({ frame, themeName });
      assert.deepEqual(marker, { x: 420, y: 300 }, `f${frame}`);
      assert.equal(traceEnd, undefined, `f${frame}`);
    });
    [exception.condition, pathLabels.exception].forEach((label) => {
      assert.deepEqual(
        _getOpacities({ frame: 52.75, themeName, label }),
        [],
        label,
      );
      assert.deepEqual(
        _getOpacities({ frame: 66, themeName, label }),
        [1],
        label,
      );
      assert.deepEqual(
        _getOpacities({ frame: 149, themeName, label }),
        [1],
        label,
      );
    });
    [exception.condition, pathLabels.exception].forEach((label) => {
      getQuarterFrames({ from: 53, to: 73 }).forEach((frame) => {
        const [opacity = 0] = _getOpacities({ frame, themeName, label });
        assert.ok(opacity >= 0.3, `${label} f${frame}: ${opacity}`);
      });
    });
  });
});

themeNames.forEach((themeName) => {
  test(`the latch opens along the branch under ${themeName}`, () => {
    const getAngle = (frame: number): number => {
      return Number(
        _read({ frame, themeName }).markup.match(
          /data-side-latch="true" transform="rotate\(([^ ]+) 420 300\)"/,
        )![1],
      );
    };
    getQuarterFrames({ from: 51, to: 52.75 }).forEach((frame) => {
      assert.equal(getAngle(frame), 0, `f${frame}`);
    });
    assert.ok(Math.abs(getAngle(53)) > 0);
    const held = getAngle(73);
    assert.equal(getAngle(149), held);
    // The first stretch of the trace runs in the same direction.
    const { marker } = _read({ frame: 76, themeName });
    const start = _read({ frame: 74, themeName }).marker;
    const direction =
      (Math.atan2(start.y - 300, start.x - 420) * 180) / Math.PI;
    assert.ok(Math.abs(direction - held) < 1, `${direction} ${held}`);
    assert.ok(marker.x > start.x);
  });
});

themeNames.forEach((themeName) => {
  test(`the trace ends on the case and neither turns back under ${themeName}`, () => {
    const isRough = ["rough-lines", "wildest-lines"].includes(themeName);
    const frames = _getStepFrames({ from: 74, to: 118 });
    const points = frames.map((frame) => {
      const { marker, traceEnd } = _read({ frame, themeName });
      assert.ok(traceEnd, `f${frame}`);
      // A hand-drawn line strays by up to 1.5 units on either axis.
      const slack = isRough ? 2.2 : 1e-6;
      assert.ok(
        Math.hypot(marker.x - traceEnd.x, marker.y - traceEnd.y) <= slack,
        `f${frame}`,
      );
      return marker;
    });
    points.slice(1).forEach((point, index) => {
      assert.ok(point.x > points[index].x, `f${frames[index + 1]}`);
      assert.ok(point.y >= points[index].y);
    });
  });
});

themeNames.forEach((themeName) => {
  test(`the case eases into the card under ${themeName}`, () => {
    getInputNames(themeName).forEach((name) => {
      const points = Array.from({ length: 19 }, (_, index) => {
        const frame = 101 + index;
        return readFrame({ frame, themeName, input: INPUTS[name] }).marker;
      });
      const steps = points.slice(1).map(({ x, y }, index) => {
        return Math.hypot(x - points[index].x, y - points[index].y);
      });
      const [last, after] = steps.slice(-2);
      const where = `${name}: ${steps.join(" ")}`;
      assert.equal(after, 0, where);
      // Slow enough to stop at once, and enough to see that it was apart.
      assert.ok(last >= 1 && last <= 3.5, where);
      steps.slice(1, -1).forEach((step, index) => {
        // No step is longer than the one before, or cut off next to it.
        assert.ok(step <= steps[index] + 0.02, `f${103 + index} ${where}`);
        assert.ok(step >= 0.7 * steps[index], `f${103 + index} ${where}`);
      });
    });
  });
});

/** The case's painted disc. */
function _getCase(read: Readonly<DetourFrame>): Box {
  return getPart(read, "data-moving-case")!;
}

/** A point of a cubic curve given by its four points on one axis. */
function _getCurvePoint({
  points: [start, startControl, endControl, end],
  share,
}: Readonly<{ points: readonly number[]; share: number }>): number {
  const rest = 1 - share;
  return (
    rest ** 3 * start +
    3 * rest ** 2 * share * startControl +
    3 * rest * share ** 2 * endControl +
    share ** 3 * end
  );
}

/** The outer edge of a hand-drawn card's border at the height of contact. */
function _getBorderAtCase(read: Readonly<DetourFrame>): number {
  // The trace is drawn after the card.
  const [card] = read.markup
    .split('data-exception-card="true"')[1]
    .split("data-exception-route");
  const { top, bottom } = getPart(read, "data-exception-card")!;
  const height = (top + bottom) / 2;
  const edges = getHandDrawnInkFromMarkup(card).flatMap(({ points, left }) => {
    const lowest = Math.min(
      ...points.map(({ x }) => {
        return x;
      }),
    );
    // Each side is drawn as a start and one curve, in two passes.
    return points.flatMap((_, index) => {
      const curve = points.slice(index, index + 4);
      if (
        index % 4 !== 0 ||
        curve.some(({ x }) => {
          return x > 750;
        })
      ) {
        return [];
      }
      return Array.from({ length: 101 }, (_unused, step) => {
        const share = step / 100;
        const [x, y] = (["x", "y"] as const).map((axis) => {
          const values = curve.map((point) => {
            return point[axis];
          });
          return _getCurvePoint({ points: values, share });
        });
        return { x: x - (lowest - left), y };
      })
        .filter(({ y }) => {
          return Math.abs(y - height) < 3;
        })
        .map(({ x }) => {
          return x;
        });
    });
  });
  assert.ok(edges.length > 0);
  return Math.min(...edges);
}

themeNames.forEach((themeName) => {
  test(`the case touches the card on f118 and never before under ${themeName}`, () => {
    const isRough = ["rough-lines", "wildest-lines"].includes(themeName);
    getQuarterFrames({ from: 73, to: 117.75 }).forEach((frame) => {
      const read = _read({ frame, themeName });
      const card = getPart(read, "data-exception-card")!;
      // A hand-drawn border strays a little to either side.
      const left = isRough ? _getBorderAtCase(read) : card.left;
      const gap = left - _getCase(read).right;
      assert.ok(gap >= (isRough ? 0 : 0.25), `f${frame}: ${gap}`);
      assert.doesNotMatch(read.markup, /data-destination-focus/);
    });
    const contact = _read({ frame: 118, themeName });
    const card = getPart(contact, "data-exception-card")!;
    // The disc's own edge meets the border, which strays when hand-drawn.
    const left = isRough ? _getBorderAtCase(contact) : card.left;
    const gap = left - _getCase(contact).right;
    assert.ok(Math.abs(gap) <= (isRough ? 1.5 : 1e-6), `${gap}`);
    assert.ok(contact.marker.y > card.top && contact.marker.y < card.bottom);
    assert.match(contact.markup, /data-destination-focus/);
    assert.deepEqual(_read({ frame: 149, themeName }).marker, contact.marker);
  });
});

themeNames.forEach((themeName) => {
  test(`there is one full case label at any time under ${themeName}`, () => {
    getQuarterFrames({ from: 30, to: 150 }).forEach((frame) => {
      assert.deepEqual(
        _getOpacities({ frame, themeName, label: caseLabel }),
        [1],
        `f${frame}`,
      );
    });
    const getLeft = (frame: number): number => {
      return getWords(_read({ frame, themeName })).find(({ label }) => {
        return label === caseLabel;
      })!.left;
    };
    // It names the case at the gate, and from contact on at the card.
    assert.ok(getLeft(117.75) < 420);
    assert.ok(getLeft(118) > 560);
  });
});

themeNames.forEach((themeName) => {
  test(`the usual route steps back but not its words under ${themeName}`, () => {
    const getRoute = (frame: number) => {
      const { ink } = _read({ frame, themeName });
      return ["before", "after"].map((part) => {
        return ink.find(({ data }) => {
          return data["data-usual-route"] === part;
        })!.opacity;
      });
    };
    assert.deepEqual(getRoute(73), [1, 1]);
    const [, dimming] = getRoute(74);
    assert.ok(dimming < 0.95, `${dimming}`);
    const [before, after] = getRoute(88);
    assert.equal(before, 1);
    assert.ok(after >= 0.3 && after <= 0.5);
    assert.deepEqual(getRoute(88), getRoute(149));
    [88, 149].forEach((frame) => {
      [rule.outcome, pathLabels.standard, rule.label].forEach((label) => {
        assert.deepEqual(
          _getOpacities({ frame, themeName, label }),
          [1],
          label,
        );
      });
    });
  });
});

themeNames.forEach((themeName) => {
  test(`nothing changes from f126 to the loop fade under ${themeName}`, () => {
    const held = draw({ frame: 126, input: DEFAULT_INPUT, themeName });
    _getStepFrames({ from: 126, to: 150 }).forEach((frame) => {
      assert.equal(_read({ frame, themeName }).markup, held);
    });
    assert.doesNotMatch(held, /data-resolved-bracket/);
  });
});

test("the tempo and the travel curve still govern the case", () => {
  const at = (options: { themeName: string; frame: number }): number => {
    return _read(options).marker.x;
  };
  assert.notEqual(
    at({ themeName: "fast-tempo", frame: 38 }),
    at({ themeName: "classic", frame: 38 }),
  );
  assert.notEqual(
    at({ themeName: "slow-start", frame: 90 }),
    at({ themeName: "classic", frame: 90 }),
  );
});

test("a mounted detour seeks like a fresh one", async (context) => {
  const tree = mountInDom(context);
  for (const frame of [20, 126, 53, 90, 118, 74, 40, 150, 73, 60, 0]) {
    const element = makeElement({ frame, input: INPUTS.above });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }
});
