/** Every tick, marker and label sits at its own value on one ruler. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  getMarkedShapes,
  type InkShape,
} from "../../RevisionRestore/__tests__/SvgInk";
import { getFrames } from "../../RevisionRestore/__tests__/themeStage";
import { getAxisX, getUncertaintyInk, INPUTS } from "./uncertaintyStage";

type Options = Parameters<typeof getUncertaintyInk>[0];
type Side = "above" | "below";

/** The painted shape under one marker, which must be the only one. */
function _getShape({
  marker,
  ...options
}: Options & { marker: string }): InkShape {
  const shapes = getMarkedShapes({ ink: getUncertaintyInk(options), marker });
  assert.equal(shapes.length, 1, `${marker} at f${options.frame}`);
  return shapes[0];
}

/** Every text that shows one number, and its side of the ruler. */
function _getNumbers({ value, ...options }: Options & { value: number }) {
  const { shapes, texts } = getUncertaintyInk(options);
  const axisY = shapes.find(({ tag }) => {
    return tag === "circle";
  })!;
  return texts
    .filter(({ label }) => {
      return label === String(value);
    })
    .map(({ left, right, top }) => {
      const side: Side = top > axisY.top ? "below" : "above";
      return { center: (left + right) / 2, side };
    });
}

function _assertNear({
  actual,
  expected,
  tolerance = 1e-6,
  context,
}: Readonly<{
  actual: number;
  expected: number;
  tolerance?: number;
  context: string;
}>): void {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${context}: ${actual} instead of ${expected}`,
  );
}

test("the default markers and labels stand at 328, 480, 556 and 708", () => {
  const options = { frame: 150 };
  const markers = {
    "lower-endpoint": 328,
    "estimate-point": 480,
    "reference-blade": 556,
    "upper-endpoint": 708,
  };
  Object.entries(markers).forEach(([marker, x]) => {
    const { left, right } = _getShape({ ...options, marker: marker });
    _assertNear({ actual: (left + right) / 2, expected: x, context: marker });
  });
  const labels: Array<[number, number, Side]> = [
    [3, 328, "below"],
    [5, 480, "below"],
    [6, 556, "above"],
    [8, 708, "below"],
  ];
  labels.forEach(([value, x, side]) => {
    const [number, ...others] = _getNumbers({ ...options, value });
    assert.deepEqual(others, [], `${value}`);
    _assertNear({
      actual: number.center,
      expected: x,
      tolerance: 0.5,
      context: `${value}`,
    });
    assert.equal(number.side, side, `${value}`);
  });
});

test("the estimate never moves", () => {
  Object.keys(INPUTS).forEach((inputName) => {
    const x = getAxisX({
      inputName,
      value: INPUTS[inputName].estimate.point,
    });
    getFrames({ from: 13, to: 179 }).forEach((frame) => {
      const { left, right } = _getShape({
        frame,
        inputName,
        marker: "estimate-point",
      });
      _assertNear({
        actual: (left + right) / 2,
        expected: x,
        context: `${inputName} f${frame}`,
      });
    });
  });
});

test("the estimate's own value is readable before the band opens", () => {
  assert.equal(_getNumbers({ frame: 37, value: 5 }).length, 1);
  assert.equal(_getNumbers({ frame: 37, value: 3 }).length, 0);
});

test("the band stands on both bounds at f86", () => {
  Object.keys(INPUTS).forEach((inputName) => {
    const { lower, upper } = INPUTS[inputName].estimate;
    const { left, right } = _getShape({
      frame: 86,
      inputName,
      marker: "interval-band",
    });
    _assertNear({
      actual: left,
      expected: getAxisX({ inputName, value: lower }),
      context: inputName,
    });
    _assertNear({
      actual: right,
      expected: getAxisX({ inputName, value: upper }),
      context: inputName,
    });
  });
});

test("nothing on the ruler is drawn at an angle", () => {
  Object.keys(INPUTS).forEach((inputName) => {
    [36, 60, 86, 99, 112, 150].forEach((frame) => {
      getUncertaintyInk({ frame, inputName })
        .shapes.flatMap(({ lines }) => {
          return lines;
        })
        .forEach(([from, to]) => {
          assert.ok(
            Math.abs(from.x - to.x) < 1e-9 || Math.abs(from.y - to.y) < 1e-9,
            `${inputName} f${frame}: ${JSON.stringify([from, to])}`,
          );
        });
    });
  });
});

test("labels with room around them stand centered on their values", () => {
  ["reference 9", "no reference", "extreme-span", "longest numbers"].forEach(
    (inputName) => {
      const { estimate, axis } = INPUTS[inputName];
      const values = [estimate.lower, estimate.point, estimate.upper];
      values.forEach((value) => {
        const x = getAxisX({ inputName, value });
        const below = _getNumbers({ frame: 150, inputName, value }).filter(
          ({ side, center }) => {
            // The ruler's own end numbers stand beside its ends.
            const isEnd = value === axis.min || value === axis.max;
            return side === "below" && (!isEnd || Math.abs(center - x) < 40);
          },
        );
        assert.equal(below.length, 1, `${inputName} ${value}`);
        _assertNear({
          actual: below[0].center,
          expected: x,
          tolerance: 0.5,
          context: `${inputName} ${value}`,
        });
      });
    },
  );
});

test("equal anchors share one tick and one label that names both roles", () => {
  const cases = {
    changed: { value: 2, roles: "Estimate and upper bound" },
    "lower equals point": { value: 3, roles: "Estimate and lower bound" },
  };
  Object.entries(cases).forEach(([inputName, { value, roles }]) => {
    const options = { frame: 150, inputName };
    const x = getAxisX({ inputName, value });
    const numbers = _getNumbers({ ...options, value });
    assert.equal(numbers.length, 1, inputName);
    _assertNear({
      actual: numbers[0].center,
      expected: x,
      tolerance: 0.5,
      context: inputName,
    });
    const names = getUncertaintyInk(options).texts.filter(({ label }) => {
      return label === roles;
    });
    assert.equal(names.length, 1, inputName);
    assert.equal(names[0].lines.length, 1, inputName);
    _assertNear({
      actual: (names[0].left + names[0].right) / 2,
      expected: x,
      tolerance: 0.5,
      context: inputName,
    });
    // The estimate does not name a bound that has not opened yet.
    assert.ok(
      getUncertaintyInk({ ...options, frame: 37 }).texts.every(({ label }) => {
        return label !== roles;
      }),
    );
  });
});

test("a reference on an anchor does not repeat the anchor's value", () => {
  assert.equal(
    _getNumbers({ frame: 150, inputName: "dense", value: 5 }).length,
    1,
  );
});

test("no reference leaves no blade, label or gap behind", () => {
  const options = { frame: 150, inputName: "no reference" };
  const ink = getUncertaintyInk(options);
  assert.deepEqual(getMarkedShapes({ ink, marker: "reference-blade" }), []);
  const withReference = getUncertaintyInk({ frame: 150 });
  const getPlaces = ({ texts }: typeof ink) => {
    return texts.map(({ label, left, top }) => {
      return { label, left, top };
    });
  };
  const places = getPlaces(ink);
  assert.deepEqual(
    getPlaces(withReference).filter(({ label }) => {
      return !["6", INPUTS.default.reference!.label].includes(label);
    }),
    places,
  );
});

test("hidden values keep only the ruler's end numbers", () => {
  const numbers = getUncertaintyInk({
    frame: 150,
    inputName: "hidden values",
  })
    .texts.map(({ label }) => {
      return label;
    })
    .filter((label) => {
      return Number.isFinite(Number(label));
    });
  assert.deepEqual(numbers.sort(), ["0", "10"]);
});

test("a reference of 9 stands clear of the upper bound of 8 at f112", () => {
  const options = { frame: 112, inputName: "reference 9" };
  const blade = _getShape({ ...options, marker: "reference-blade" });
  const band = _getShape({ ...options, marker: "interval-band" });
  _assertNear({ actual: blade.left, expected: 784, context: "reference" });
  _assertNear({ actual: band.right, expected: 708, context: "upper bound" });
  const { texts } = getUncertaintyInk(options);
  [INPUTS["reference 9"].interpretation, "Demo planning allowance"].forEach(
    (label) => {
      assert.ok(
        texts
          .map((text) => {
            return text.label;
          })
          .includes(label),
        label,
      );
    },
  );
});

test("close neighbors take two rows, joined by one vertical leader", () => {
  [
    "bounds one label width apart",
    "tiny span",
    "tiny span at the start",
    "tiny merged span at the end",
    "longest words",
  ].forEach((inputName) => {
    const { estimate } = INPUTS[inputName];
    const options = { frame: 150, inputName };
    const { texts } = getUncertaintyInk(options);
    const x = getAxisX({ inputName, value: estimate.point });
    const leader = _getShape({ ...options, marker: "value-leader" });
    const marker = _getShape({ ...options, marker: "estimate-point" });
    _assertNear({ actual: leader.left, expected: x, context: inputName });
    _assertNear({ actual: leader.right, expected: x, context: inputName });
    const own = texts.find(({ label, top }) => {
      return label === String(estimate.point) && top > leader.bottom;
    });
    assert.ok(own, `${inputName}: the leader ends at the estimate's value`);
    _assertNear({
      actual: (own.left + own.right) / 2,
      expected: x,
      tolerance: 0.5,
      context: inputName,
    });
    assert.ok(own.top - leader.bottom <= 8, `${inputName}: far from its value`);
    assert.ok(leader.top - marker.bottom <= 4, `${inputName}: far from marker`);
    [estimate.lower, estimate.upper]
      .filter((value) => {
        return value !== estimate.point;
      })
      .forEach((value) => {
        const bound = texts.find(({ label, top, bottom }) => {
          return (
            label === String(value) && top > marker.bottom && bottom < own.top
          );
        });
        assert.ok(bound, `${inputName}: ${value} has its own row`);
        // The label stays as near to its tick as the leader lets it.
        const boundX = getAxisX({ inputName, value });
        const gap = value < estimate.point ? x - bound.right : bound.left - x;
        const isCentered =
          Math.abs((bound.left + bound.right) / 2 - boundX) <= 0.5;
        assert.ok(isCentered || (gap > 2 && gap <= 9), `${inputName}: ${gap}`);
      });
  });
});

test("an end number keeps clear of a marker on the ruler's end", () => {
  const options = { frame: 150, inputName: "minimum" };
  const marker = _getShape({ ...options, marker: "estimate-point" });
  const number = getUncertaintyInk(options).texts.find(({ label }) => {
    return label === "0";
  })!;
  assert.ok(marker.left - number.right >= 6);
});

test("24-character values take two lines", () => {
  const { texts } = getUncertaintyInk({
    frame: 150,
    inputName: "longest numbers",
  });
  const { estimate } = INPUTS["longest numbers"];
  assert.equal(String(estimate.point).length, 23);
  assert.equal(String(estimate.lower).length, 24);
  [estimate.point, estimate.upper].forEach((value) => {
    const own = texts.find(({ label }) => {
      return label === String(value);
    })!;
    assert.equal(own.lines.length, 2, `${value}`);
  });
});
