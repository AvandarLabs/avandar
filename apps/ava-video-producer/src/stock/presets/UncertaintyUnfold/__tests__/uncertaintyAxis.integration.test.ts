/** Every tick, marker and label sits at its own value on one ruler. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  getMarkedShapes,
  hasOverlap,
  hasStrokeInBox,
} from "../../RevisionRestore/__tests__/SvgInk";
import { getFrames } from "../../RevisionRestore/__tests__/themeStage";
import {
  assertNear,
  getAxisX,
  getMarkedShape,
  getUncertaintyInk,
  INPUTS,
} from "./uncertaintyStage";

type Options = Parameters<typeof getUncertaintyInk>[0];
type Side = "above" | "below";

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

test("the default markers and labels stand at 328, 480, 556 and 708", () => {
  const options = { frame: 150 };
  const markers = {
    "lower-endpoint": 328,
    "estimate-point": 480,
    "reference-blade": 556,
    "upper-endpoint": 708,
  };
  Object.entries(markers).forEach(([marker, x]) => {
    const { left, right } = getMarkedShape({ ...options, marker: marker });
    assertNear({ actual: (left + right) / 2, expected: x, context: marker });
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
    assertNear({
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
      const { left, right } = getMarkedShape({
        frame,
        inputName,
        marker: "estimate-point",
      });
      assertNear({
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
    const { left, right } = getMarkedShape({
      frame: 86,
      inputName,
      marker: "interval-band",
    });
    assertNear({
      actual: left,
      expected: getAxisX({ inputName, value: lower }),
      context: inputName,
    });
    assertNear({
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
      const { estimate } = INPUTS[inputName];
      const values = [estimate.lower, estimate.point, estimate.upper];
      values.forEach((value) => {
        const x = getAxisX({ inputName, value });
        const numbers = _getNumbers({ frame: 150, inputName, value });
        assert.equal(numbers.length, 1, `${inputName} ${value}`);
        assert.equal(numbers[0].side, "below", `${inputName} ${value}`);
        assertNear({
          actual: numbers[0].center,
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
    assertNear({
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
    assertNear({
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

test("nothing is ever painted over the estimate", () => {
  ["classic", "heavy-lines", "wildest-lines"].forEach((themeName) => {
    Object.keys(INPUTS).forEach((inputName) => {
      [37, 60, 86, 100, 111, 150].forEach((frame) => {
        const { shapes } = getUncertaintyInk({ frame, inputName, themeName });
        const markerIndex = shapes.findIndex(({ markers }) => {
          return "data-estimate-point" in markers;
        });
        const marker = shapes[markerIndex];
        shapes.slice(markerIndex + 1).forEach((shape) => {
          assert.equal(
            hasStrokeInBox({ shape, box: marker }) || hasOverlap(shape, marker),
            false,
            `${inputName} f${frame} ${themeName}: ${JSON.stringify(shape.markers)}`,
          );
        });
      });
    });
  });
});

test("the reference's name and value stand centered on its blade", () => {
  Object.entries(INPUTS).forEach(([inputName, { axis, reference }]) => {
    if (!reference) {
      return;
    }
    const isOnEnd = [axis.min, axis.max].includes(reference.value);
    const x = getAxisX({ inputName, value: reference.value });
    const { texts } = getUncertaintyInk({ frame: 150, inputName });
    // The estimate may have the same name, which is painted first.
    const name = texts
      .filter(({ label }) => {
        return label === reference.label;
      })
      .at(-1)!;
    const half = (name.right - name.left) / 2;
    const hasRoom = x - half >= 4 && x + half <= 956;
    // Only the edge of the canvas may push aside a name that is one long word.
    if (hasRoom || reference.label.includes(" ")) {
      assertNear({
        actual: (name.left + name.right) / 2,
        expected: x,
        tolerance: 0.5,
        context: inputName,
      });
    } else {
      assert.ok(name.left < x && name.right > x, inputName);
    }
    _getNumbers({ frame: 150, inputName, value: reference.value })
      .filter(({ side }) => {
        // On the ruler's end, the only number is the end's own, beside it.
        return side === "above" && !isOnEnd;
      })
      .forEach(({ center }) => {
        assertNear({
          actual: center,
          expected: x,
          tolerance: 0.5,
          context: inputName,
        });
      });
  });
  const { texts } = getUncertaintyInk({ frame: 112, inputName: "reference 9" });
  ["Demo planning allowance", "9"].forEach((label) => {
    const text = texts.find((candidate) => {
      return candidate.label === label;
    })!;
    assertNear({
      actual: (text.left + text.right) / 2,
      expected: 784,
      tolerance: 0.5,
      context: label,
    });
  });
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

test("a reference of 9 stands clear of the upper bound of 8 at f112", () => {
  const options = { frame: 112, inputName: "reference 9" };
  const blade = getMarkedShape({ ...options, marker: "reference-blade" });
  const band = getMarkedShape({ ...options, marker: "interval-band" });
  assertNear({ actual: blade.left, expected: 784, context: "reference" });
  assertNear({ actual: band.right, expected: 708, context: "upper bound" });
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
    "tiny span at a long start",
    "tiny merged span at the end",
    "longest words",
  ].forEach((inputName) => {
    const { estimate } = INPUTS[inputName];
    const options = { frame: 150, inputName };
    const { texts } = getUncertaintyInk(options);
    const x = getAxisX({ inputName, value: estimate.point });
    const leader = getMarkedShape({ ...options, marker: "value-leader" });
    const marker = getMarkedShape({ ...options, marker: "estimate-point" });
    assertNear({ actual: leader.left, expected: x, context: inputName });
    assertNear({ actual: leader.right, expected: x, context: inputName });
    const own = texts.find(({ label, top }) => {
      return label === String(estimate.point) && top > leader.bottom;
    });
    assert.ok(own, `${inputName}: the leader ends at the estimate's value`);
    assertNear({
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
