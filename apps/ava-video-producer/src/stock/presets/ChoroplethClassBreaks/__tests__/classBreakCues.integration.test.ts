import assert from "node:assert/strict";
import test from "node:test";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { getBreakProgress, getCurveMiddle } from "../breakProgressHelpers";
import {
  CLASS_BREAK_INPUT_NAMES,
  CLASS_BREAK_INPUTS,
  classBreakStage,
  getMarkAttributes,
  getMarkValues,
} from "./classBreakStage";
import type { Input } from "../ChoroplethClassBreaks.schema";

const { draw, getMotion, timingThemes } = classBreakStage;
type Shot = { input?: Input; frame: number; themeName?: string };

/** What one frame says about the border and the zones. */
type Reading = {
  /** The border the mark stands at. */
  border: number;
  /** The number at the mark. */
  number: string;
  /** The place of the scheme that is marked as current, or none. */
  current: string[];
  classes: string[];
};

function _draw({
  input = CLASS_BREAK_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

function _read(shot: Readonly<Shot>): Reading {
  const markup = _draw(shot);
  const [border] = getMarkAttributes({
    ...{ markup, name: "threshold", attribute: "data-value" },
  });
  const [number] = getMarkValues({ markup, name: "threshold-number" });
  return {
    border: Number(border),
    number,
    current: getMarkValues({ markup, name: "current-scheme" }),
    classes: getMarkValues({ markup, name: "class" }),
  };
}

function _getClass({
  value,
  border,
}: Readonly<{ value: number | null; border: number }>): string {
  return value === null ? "missing" : value < border ? "low" : "high";
}

test("the border is at 5 to f47, at 4 on f84 and at 3 from f101", () => {
  timingThemes.forEach((themeName) => {
    const rows = [12, 46, 47, 84, 101, 102, 165].map((frame) => {
      const { border, number } = _read({ frame, themeName });
      return [frame, border, number];
    });
    assert.deepEqual(
      rows,
      [
        [12, 5, "5.0"],
        [46, 5, "5.0"],
        [47, 5, "5.0"],
        [84, 4, "4.0"],
        [101, 3, "3.0"],
        [102, 3, "3.0"],
        [165, 3, "3.0"],
      ],
      themeName,
    );
  });
});

test("the border only ever goes on, and is on its way in between", () => {
  timingThemes.forEach((themeName) => {
    const { easing } = getMotion(themeName).travel;
    const middle = getCurveMiddle(easing);
    const steps = getQuarterFrames({ from: 47, to: 101 }).map((frame) => {
      return getBreakProgress({ frame, easing, middle });
    });
    steps.slice(1).forEach((progress, index) => {
      const where = `${themeName} f${47.25 + index / 4}`;
      assert.ok(progress >= steps[index], where);
    });
    // Neither half is spent standing still, and no step is a leap.
    const [early, late] = [steps[25 * 4], steps[46 * 4]];
    assert.ok(early > 0 && early < 0.5, `${themeName} ${early}`);
    assert.ok(late > 0.5 && late < 1, `${themeName} ${late}`);
    [72, 93].forEach((frame) => {
      const { border } = _read({ frame, themeName });
      const progress = steps[(frame - 47) * 4];
      assert.ok(Math.abs(border - (5 - 2 * progress)) < 1e-9, themeName);
    });
  });
});

test("only Zone B changes its class, exactly when the border is at 4", () => {
  timingThemes.forEach((themeName) => {
    [46, 60, 83, 83.75].forEach((frame) => {
      const { classes } = _read({ frame, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(classes, ["low", "low", "high", "missing"], where);
    });
    [84, 84.25, 101, 165].forEach((frame) => {
      const { classes } = _read({ frame, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(classes, ["low", "high", "high", "missing"], where);
    });
  });
});

test("mark, number and classes say the same on every frame", () => {
  CLASS_BREAK_INPUT_NAMES.forEach((name) => {
    const input = CLASS_BREAK_INPUTS[name];
    for (let frame = 46; frame <= 103; frame += 0.85) {
      const { border, number, classes } = _read({ frame, input });
      [border, Number(number)].forEach((value) => {
        const expected = input.zones.map((zone) => {
          return _getClass({ value: zone.value, border: value });
        });
        assert.deepEqual(classes, expected, `${name} f${frame} ${number}`);
      });
    }
  });
});

test("the first scheme is current to f46, the second one from f102", () => {
  timingThemes.forEach((themeName) => {
    (["default", "changed"] as const).forEach((name) => {
      const input = CLASS_BREAK_INPUTS[name];
      const getCurrent = (frame: number): string[] => {
        return _read({ frame, input, themeName }).current;
      };
      const where = `${themeName} ${name}`;
      [12, 30, 46].forEach((frame) => {
        assert.deepEqual(getCurrent(frame), ["0"], where);
      });
      [47.25, 84, 101].forEach((frame) => {
        assert.deepEqual(getCurrent(frame), [], where);
      });
      [102, 140, 165].forEach((frame) => {
        assert.deepEqual(getCurrent(frame), ["1"], where);
      });
    });
  });
});

test("on the way up B stays high at 4 and is low as soon as it is over", () => {
  const input = CLASS_BREAK_INPUTS.rising;
  timingThemes.forEach((themeName) => {
    const at = _read({ frame: 84, input, themeName });
    assert.equal(at.number, "4.0", themeName);
    assert.equal(at.classes[1], "high", themeName);
    const over = _read({ frame: 84.25, input, themeName });
    assert.ok(over.border > 4 && Number(over.number) > 4, themeName);
    assert.equal(over.classes[1], "low", themeName);
    assert.equal(_read({ frame: 165, input, themeName }).number, "5.0");
  });
});

test("values close to the border can be told from it by its number", () => {
  const input = CLASS_BREAK_INPUTS.closeValues;
  const numbers = getQuarterFrames({ from: 47, to: 101 }).map((frame) => {
    return _read({ frame, input }).number;
  });
  assert.equal(numbers[0], "4.020");
  assert.equal(numbers[numbers.length - 1], "3.980");
  assert.ok(new Set(numbers).size > 12);
  numbers.forEach((number) => {
    assert.ok(number.length <= 8, number);
  });
});

test("the number keeps its decimals and never turns back on its way", () => {
  const ends = {
    default: ["5.0", "3.0"],
    rising: ["3.0", "5.0"],
    closeValues: ["4.020", "3.980"],
    decimals: ["66.67", "33.33"],
    changed: ["4", "4"],
  };
  (Object.keys(ends) as Array<keyof typeof ends>).forEach((name) => {
    const input = CLASS_BREAK_INPUTS[name];
    const numbers = getQuarterFrames({ from: 46, to: 102 }).map((frame) => {
      return _read({ frame, input }).number;
    });
    assert.deepEqual([numbers[0], numbers[numbers.length - 1]], ends[name]);
    const getNumDecimals = (number: string): number => {
      return number.split(".")[1]?.length ?? 0;
    };
    const [from, to] = ends[name].map(Number);
    numbers.slice(1).forEach((number, index) => {
      const before = numbers[index];
      const where = `${name} f${46.25 + index / 4} ${before} ${number}`;
      assert.equal(getNumDecimals(number), getNumDecimals(before), where);
      const step = Number(number) - Number(before);
      assert.ok(step * Math.sign(to - from) >= 0, where);
    });
  });
});

test("borders with endless decimals are rounded on their own side", () => {
  const input = {
    ...CLASS_BREAK_INPUTS.decimals,
    zones: [100 / 3, 200 / 3, 50].map((value, index) => {
      return { id: String(index), label: `Zone ${index}`, value };
    }),
    schemes: [
      { label: "Two thirds", breaks: [0, 200 / 3, 100] },
      { label: "One third", breaks: [0, 100 / 3, 100] },
    ],
  };
  getQuarterFrames({ from: 46, to: 102 }).forEach((frame) => {
    const { border, number } = _read({ frame, input });
    assert.match(number, /^\d\d\.\d{4}$/u);
    assert.ok(Math.abs(Number(number) - border) < 0.0002, `f${frame}`);
    input.zones.forEach(({ value }) => {
      assert.equal(
        _getClass({ value, border: Number(number) }),
        _getClass({ value, border }),
        `f${frame} ${number}`,
      );
    });
  });
});

test("two close values on a long way get enough decimals between them", () => {
  const input = {
    ...CLASS_BREAK_INPUTS.default,
    zones: [4, 4.01, 9].map((value, index) => {
      return { id: String(index), label: `Zone ${index}`, value };
    }),
  };
  for (let frame = 80; frame <= 86; frame += 0.05) {
    const { number, classes } = _read({ frame, input });
    const where = `f${frame} ${number}`;
    assert.match(number, /^\d\.\d{3}$/u, where);
    const expected = input.zones.map(({ value }) => {
      return _getClass({ value, border: Number(number) });
    });
    assert.deepEqual(classes, expected, where);
  }
});

test("the number is on a value only while the border is on it", () => {
  (["default", "rising", "closeValues"] as const).forEach((name) => {
    const input = CLASS_BREAK_INPUTS[name];
    getQuarterFrames({ from: 80, to: 88 }).forEach((frame) => {
      const { border, number } = _read({ frame, input });
      input.zones.forEach(({ value }) => {
        const where = `${name} f${frame} ${number}`;
        assert.equal(Number(number) === value, border === value, where);
      });
    });
  });
});

test("the high class is painted at least twice as strong as the low one", () => {
  timingThemes.forEach((themeName) => {
    const markup = _draw({ frame: 120, themeName });
    const [low, high] = getMarkAttributes({
      ...{ markup, name: "class-part", attribute: "fill-opacity" },
    });
    assert.ok(Number(high) >= 2 * Number(low), `${themeName} ${low} ${high}`);
  });
});

test("points share a place for equal values, and each has a named row", () => {
  const input = CLASS_BREAK_INPUTS.closeValues;
  const markup = _draw({ frame: 120, input });
  const points = getMarkValues({ markup, name: "value-tick" });
  assert.deepEqual([...points].sort(), ["a", "b", "c", "d"]);
  const read = (attribute: string): string[] => {
    return getMarkAttributes({ markup, name: "value-tick", attribute });
  };
  const [places, heights] = [read("cx"), read("cy")];
  const [one, other] = [points.indexOf("b"), points.indexOf("d")];
  assert.equal(places[one], places[other]);
  assert.notEqual(heights[one], heights[other]);
  // The rows go up with the scale, whatever the order of the zones.
  const rows = getMarkValues({ markup, name: "value-key" });
  assert.deepEqual(rows, ["a", "b", "d", "c"]);
});

test("without points the ruler keeps its scale, its mark and its number", () => {
  const input = { ...CLASS_BREAK_INPUTS.default, showValueRuler: false };
  [46, 84, 120].forEach((frame) => {
    const markup = _draw({ frame, input });
    assert.deepEqual(getMarkValues({ markup, name: "value-tick" }), []);
    assert.deepEqual(getMarkValues({ markup, name: "value-key" }), []);
    assert.deepEqual(_read({ frame, input }), _read({ frame }));
    const parts = getMarkValues({ markup, name: "class-part" });
    assert.deepEqual(parts, ["low", "high"]);
  });
});

test("the same border twice: only the current mark goes over", () => {
  const input = CLASS_BREAK_INPUTS.changed;
  const getZonesAndRuler = (frame: number): string => {
    const [scene] = _draw({ frame, input }).split("<g data-class-legend-index");
    return scene;
  };
  const before = getZonesAndRuler(46);
  assert.match(before, /data-threshold-number="4"/);
  [60, 84, 101, 130].forEach((frame) => {
    assert.equal(getZonesAndRuler(frame), before, `f${frame}`);
  });
  const getMark = (frame: number): string[] => {
    const markup = _draw({ frame, input });
    return getMarkAttributes({ markup, name: "scheme-mark", attribute: "y" });
  };
  assert.notDeepEqual(getMark(46), getMark(102));
});

test("zones have one of two colors, and the key has the same ones", () => {
  ["classic", "avandar", "inter-studio"].forEach((themeName) => {
    const paints = new Set<string>();
    for (let frame = 47; frame <= 102; frame += 0.85) {
      const markup = _draw({ frame, themeName });
      const surfaces = markup.match(/<[^>]*data-class-surface="[^>]*>/g) ?? [];
      const swatches = markup.match(/<[^>]*data-class-swatch="[^>]*>/g) ?? [];
      assert.equal(surfaces.length, 4);
      const getPaints = (tags: readonly string[]): string[] => {
        return tags.map((tag) => {
          return ["class-(?:surface|swatch)", "fill", "fill-opacity"]
            .map((name) => {
              return tag.match(new RegExp(`${name}="([^"]*)"`))?.[1];
            })
            .join(" ");
        });
      };
      const keys = new Set(getPaints(swatches));
      assert.equal(keys.size, 3, `${themeName} f${frame}`);
      getPaints(surfaces).forEach((paint) => {
        assert.ok(keys.has(paint), `${themeName} f${frame} ${paint}`);
        paints.add(paint);
      });
    }
    assert.equal(paints.size, 3, themeName);
  });
});

test("a zone that changes is outlined for a moment, and no other one", () => {
  timingThemes.forEach((themeName) => {
    const getOutlined = (frame: number): string[] => {
      const markup = _draw({ frame, themeName });
      return getMarkValues({ markup, name: "changed-zone" });
    };
    [46, 83.75, 102, 165].forEach((frame) => {
      assert.deepEqual(getOutlined(frame), [], `${themeName} f${frame}`);
    });
    [84, 90].forEach((frame) => {
      assert.deepEqual(getOutlined(frame), ["b"], `${themeName} f${frame}`);
    });
  });
});

test("nothing shows before f12, all stands by f46 and again from f102", () => {
  timingThemes.forEach((themeName) => {
    CLASS_BREAK_INPUT_NAMES.forEach((name) => {
      const input = CLASS_BREAK_INPUTS[name];
      const shot = { input, themeName };
      const where = `${themeName} ${name}`;
      const early = _draw({ ...shot, frame: 11.75 });
      ["zone", "threshold", "class-legend-index"].forEach((mark) => {
        const marks = getMarkValues({ markup: early, name: mark });
        assert.deepEqual(marks, [], where);
      });
      const scene = _draw({ ...shot, frame: 46 });
      assert.equal(_draw({ ...shot, frame: 46.75 }), scene, where);
      const end = _draw({ ...shot, frame: 102 });
      [120.3, 165].forEach((frame) => {
        assert.equal(_draw({ ...shot, frame }), end, where);
      });
    });
  });
});

test("with one zone that has data, the end of the scale is still high", () => {
  const input = CLASS_BREAK_INPUTS.oneValue;
  [46, 84, 165].forEach((frame) => {
    const { classes } = _read({ frame, input });
    assert.deepEqual(classes, ["missing", "high", "missing", "missing"]);
    const markup = _draw({ frame, input });
    assert.deepEqual(getMarkValues({ markup, name: "value-key" }), ["b"]);
  });
});
