import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getArrival,
  getEndX,
  MEASUREMENT_INPUTS,
  MEASUREMENT_NAMES,
  measurementStage,
} from "./measurementStage";
import type { Shot } from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import type { Input } from "../PublicWorksMeasurementCheck.schema";

const { drawShot, getMarkedBox, getMarkedInk, timingThemes } = measurementStage;

function _getWords(shot: Readonly<Shot<Input>>) {
  return getWordsFromMarkup(drawShot(shot));
}

/** The middle and the ends of a marked part, across. */
function _getSpan(shot: Readonly<Shot<Input> & Readonly<{ name: string }>>) {
  const box = getMarkedBox(shot);
  return (
    box && {
      left: box.left,
      right: box.right,
      middle: (box.left + box.right) / 2,
    }
  );
}

/** The numbers that stand by the two ends. */
function _getEndNumbers(shot: Readonly<Shot<Input>>): string[] {
  return _getWords(shot)
    .filter(({ top, bottom }) => {
      return top > 296 && bottom < 326;
    })
    .map(({ label }) => {
      return label;
    });
}

test("the measured number and its mark come with the tape and not before", () => {
  (["default", "changed", "nearEqual"] as const).forEach((name) => {
    const input = MEASUREMENT_INPUTS[name];
    const measured = String(input.observation.length);
    const promised = String(input.specification.length);
    timingThemes.forEach((themeName) => {
      const arrival = getArrival(themeName);
      const where = `${name} ${themeName}`;
      [12, 41, arrival - 0.25].forEach((frame) => {
        const shot = { frame, input, themeName };
        assert.deepEqual(_getEndNumbers(shot), [promised], `${where} ${frame}`);
        assert.equal(
          _getSpan({ ...shot, name: "data-observed-mark" }),
          undefined,
          `${where} ${frame}`,
        );
      });
      const shot = { frame: arrival + 14, input, themeName };
      assert.deepEqual(
        new Set(_getEndNumbers(shot)),
        new Set([promised, measured]),
        where,
      );
      const mark = _getSpan({ ...shot, name: "data-observed-mark" })!;
      const end = getEndX(input.observation.length);
      assert.ok(Math.abs(mark.middle - end) < 1.6, where);
    });
  });
});

test("the source of the measurement is there from the start", () => {
  const { sourceLabel } = MEASUREMENT_INPUTS.default.observation;
  [12, 41, 150].forEach((frame) => {
    const words = _getWords({ frame }).map(({ label }) => {
      return label;
    });
    assert.ok(words.includes(sourceLabel), `f${frame}`);
  });
});

test("the tape is flat at zero, with nobody's arms over it", () => {
  timingThemes.forEach((themeName) => {
    [12, 20, 35, 36].forEach((frame) => {
      const shot = { frame, themeName };
      const tape = getMarkedBox({ ...shot, name: "data-tape" })!;
      const level = (tape.top + tape.bottom) / 2;
      getMarkedInk({ ...shot, name: "data-tape-hand" }).forEach((arm) => {
        assert.ok(arm.top > level - 5, `${themeName} f${frame}`);
        assert.ok(arm.bottom < level + 5, `${themeName} f${frame}`);
      });
    });
  });
});

test("the tape runs from zero to the hand that pulls it, and stops at the end", () => {
  MEASUREMENT_NAMES.forEach((name) => {
    const input = MEASUREMENT_INPUTS[name];
    const end = getEndX(input.observation.length);
    timingThemes.forEach((themeName) => {
      const arrival = getArrival(themeName);
      const lefts = [20, 36, 50, 70, arrival, 150].map((frame) => {
        const shot = { frame, input, themeName };
        const where = `${name} ${themeName} f${frame}`;
        const tape = getMarkedBox({ ...shot, name: "data-tape" })!;
        const [holder, puller] = input.observers.map(({ id }) => {
          return getMarkedBox({ ...shot, name: "data-tape-hand", value: id })!;
        });
        assert.ok(Math.abs(tape.left - 200) < 4, `${where} zero`);
        assert.ok(Math.abs(holder.right - 200) < 4, `${where} holder`);
        assert.ok(Math.abs(puller.left - tape.right) < 5, `${where} puller`);
        return puller.left;
      });
      lefts.slice(1).forEach((left, index) => {
        assert.ok(left >= lefts[index] - 1e-6, `${name} ${themeName}`);
      });
      const cap = getMarkedBox({
        frame: arrival,
        input,
        themeName,
        name: "data-actual-structure",
      })!;
      assert.ok(Math.abs(lefts[4] - lefts[5]) < 0.01, `${name} ${themeName}`);
      assert.ok(Math.abs(cap.right - end) < 4, `${name} ${themeName}`);
    });
  });
});

test("the name of whoever pulls goes with them, and the other name stays", () => {
  const { observers } = MEASUREMENT_INPUTS.default;
  const [holder, puller] = observers.map(({ label }) => {
    return (frame: number) => {
      const word = _getWords({ frame }).find(propEq("label", label))!;
      return (word.left + word.right) / 2;
    };
  });
  assert.equal(holder(20), holder(150));
  const person = getMarkedBox({
    frame: 108,
    name: "data-observer-figure",
    value: "b",
  })!;
  assert.ok(Math.abs(puller(108) - (person.left + person.right) / 2) < 2);
  assert.ok(puller(108) - puller(20) > 60);
});

test("the bracket reaches from one end to the other, with the signed difference", () => {
  const expected = {
    default: { from: 395, to: 460, text: "-1 Demo metres" },
    changed: { from: 427.5, to: 541.25, text: "+1.75 Demo metres" },
  };
  (["default", "changed"] as const).forEach((name) => {
    const input = MEASUREMENT_INPUTS[name];
    const { from, to, text } = expected[name];
    timingThemes.forEach((themeName) => {
      const shot = { frame: 123, input, themeName };
      const where = `${name} ${themeName}`;
      const bracket = _getSpan({ ...shot, name: "data-difference-bracket" })!;
      assert.ok(Math.abs(bracket.left - from) < 3, where);
      assert.ok(Math.abs(bracket.right - to) < 3, where);
      const word = _getWords(shot).find(({ label }) => {
        return label === text;
      })!;
      assert.ok(word, where);
      const middle = (word.left + word.right) / 2;
      assert.ok(Math.abs(middle - (from + to) / 2) < 2, `${where} over it`);
      const box = getMarkedBox({ ...shot, name: "data-difference-bracket" })!;
      assert.ok(box.top - word.bottom < 20, `${where} near`);
      getMarkedInk({ ...shot, name: "data-difference-bracket" }).forEach(
        ({ opacity }) => {
          assert.ok(opacity >= 0.9, where);
        },
      );
    });
    const early = { frame: 107.75, input };
    assert.equal(
      _getSpan({ ...early, name: "data-difference-bracket" }),
      undefined,
    );
    assert.ok(!drawShot(early).includes(input.labels.difference), name);
  });
});

test("equal lengths have one mark, and zero only when the difference is on", () => {
  [true, false].forEach((isOn) => {
    const name = isOn ? "equalLengths" : "equalWithoutDifference";
    const shot = { frame: 150, input: MEASUREMENT_INPUTS[name] };
    const middles = ["data-observed-mark", "data-promised-mark"].flatMap(
      (mark) => {
        return _getSpan({ ...shot, name: mark })?.middle ?? [];
      },
    );
    assert.equal(new Set(middles).size, 1, name);
    assert.equal(
      _getWords(shot).some(({ label }) => {
        return label === "0 Demo metres";
      }),
      isOn,
      name,
    );
    assert.equal(
      _getSpan({ ...shot, name: "data-difference-bracket" }),
      undefined,
    );
  });
});

test("the marks keep their true places when the lengths are nearly the same", () => {
  const shot = { frame: 150, input: MEASUREMENT_INPUTS.nearEqual };
  const observed = _getSpan({ ...shot, name: "data-observed-mark" })!;
  const promised = _getSpan({ ...shot, name: "data-promised-mark" })!;
  assert.ok(Math.abs(observed.middle - getEndX(4.05)) < 0.01);
  assert.ok(Math.abs(promised.middle - getEndX(4)) < 0.01);
  const bracket = _getSpan({ ...shot, name: "data-difference-bracket" })!;
  assert.ok(bracket.right - bracket.left > 20);
});

test("turning the difference off takes away nothing else", () => {
  const [on, off] = (["default", "withoutDifference"] as const).map((name) => {
    return { frame: 150, input: MEASUREMENT_INPUTS[name] };
  });
  assert.deepEqual(_getEndNumbers(off), _getEndNumbers(on));
  ["data-observed-mark", "data-promised-mark", "data-tape"].forEach((name) => {
    assert.deepEqual(_getSpan({ ...off, name }), _getSpan({ ...on, name }));
  });
  assert.equal(
    _getSpan({ ...off, name: "data-difference-bracket" }),
    undefined,
  );
  assert.ok(!drawShot(off).includes(off.input.labels.difference));
});

test("the ruler is numbered from zero to the next whole number", () => {
  const lasts = {
    default: 5,
    changed: 6,
    nearEqual: 5,
    shortest: 8,
    dense: 8,
  };
  Object.entries(lasts).forEach(([name, last]) => {
    const input = MEASUREMENT_INPUTS[name as keyof typeof lasts];
    const numbers = _getWords({ frame: 30, input }).filter(
      ({ top, bottom }) => {
        return top > 404 && bottom < 432;
      },
    );
    const digits = numbers.filter(({ label }) => {
      return /^\d$/.test(label);
    });
    assert.deepEqual(
      digits.map(({ label }) => {
        return Number(label);
      }),
      Array.from({ length: last + 1 }, (_, index) => {
        return index;
      }),
      name,
    );
    digits.forEach(({ label, left, right }) => {
      assert.ok(
        Math.abs((left + right) / 2 - getEndX(Number(label))) < 1,
        name,
      );
    });
  });
});

test("everything has settled by f150", () => {
  MEASUREMENT_NAMES.forEach((name) => {
    const input = MEASUREMENT_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const settled = drawShot({ frame: 123, input, themeName });
      getQuarterFrames({ from: 148, to: 151 }).forEach((frame) => {
        assert.equal(
          drawShot({ frame, input, themeName }),
          settled,
          `${name} ${themeName} f${frame}`,
        );
      });
    });
  });
});
