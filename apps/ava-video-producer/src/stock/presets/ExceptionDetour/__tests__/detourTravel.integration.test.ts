/** Cues, the case's travel, its name and contact under every theme. */
import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../OfflineLedger/__tests__/mountInDom";
import { DEFAULT_INPUT } from "../ExceptionDetour.fixtures";
import {
  draw,
  getPart,
  getWords,
  INPUTS,
  makeElement,
  readFrame,
  themeNames,
  type DetourFrame,
} from "./detourStage";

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
    .filter((word) => {
      return word.label === label;
    })
    .map(({ opacity }) => {
      return opacity;
    });
}

themeNames.forEach((themeName) => {
  test(`the case is seated and still while the exception is read under ${themeName}`, () => {
    _getStepFrames({ from: 52, to: 73 }).forEach((frame) => {
      assert.deepEqual(_read({ frame, themeName }).marker, { x: 420, y: 300 });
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
    const [atCue] = _getOpacities({
      frame: 53,
      themeName,
      label: pathLabels.exception,
    });
    assert.ok(atCue >= 0.3, `${atCue}`);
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
    assert.equal(getAngle(52), 0);
    const held = getAngle(73);
    assert.equal(getAngle(149), held);
    // The first stretch of the trace runs in the same direction.
    const { marker } = _read({ frame: 76, themeName });
    const start = _read({ frame: 73.25, themeName }).marker;
    const direction =
      (Math.atan2(start.y - 300, start.x - 420) * 180) / Math.PI;
    assert.ok(Math.abs(direction - held) < 1, `${direction} ${held}`);
    assert.ok(marker.x > start.x);
  });
});

themeNames.forEach((themeName) => {
  test(`the trace ends on the case and neither turns back under ${themeName}`, () => {
    const isRough = ["rough-lines", "wildest-lines"].includes(themeName);
    assert.equal(_read({ frame: 73, themeName }).traceEnd, undefined);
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
  test(`the case meets the card on f118 under ${themeName}`, () => {
    const before = _read({ frame: 117, themeName });
    const contact = _read({ frame: 118, themeName });
    const card = getPart(contact, "data-exception-card")!;
    assert.ok(Math.abs(contact.marker.x - card.left) <= 2.1);
    assert.ok(contact.marker.y > card.top && contact.marker.y < card.bottom);
    assert.ok(before.marker.x < contact.marker.x - 0.05);
    assert.doesNotMatch(before.markup, /data-destination-focus/);
    assert.match(contact.markup, /data-destination-focus/);
    assert.deepEqual(_read({ frame: 149, themeName }).marker, contact.marker);
  });
});

themeNames.forEach((themeName) => {
  test(`there is one case label at a time under ${themeName}`, () => {
    [..._getStepFrames({ from: 31, to: 117 }), 117.75].forEach((frame) => {
      assert.deepEqual(
        _getOpacities({ frame, themeName, label: caseLabel }),
        [1],
      );
    });
    _getStepFrames({ from: 118, to: 126 }).forEach((frame) => {
      const opacities = _getOpacities({ frame, themeName, label: caseLabel });
      const total = opacities.reduce((sum, opacity) => {
        return sum + opacity;
      }, 0);
      assert.ok(Math.abs(total - 1) < 1e-6, `f${frame} ${opacities}`);
    });
    const held = getWords(_read({ frame: 126, themeName })).filter(
      ({ label }) => {
        return label === caseLabel;
      },
    );
    assert.equal(held.length, 1);
    assert.equal(held[0].opacity, 1);
    // It names the case at the card and no longer at the gate.
    assert.ok(held[0].left > 560);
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
