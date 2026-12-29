import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { SvgFrames } from "../../../../../tests/helpers/SvgPaintAssertions/SvgFrames";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { KERNEL_INPUT_NAMES, KERNEL_INPUTS, kernelStage } from "./kernelStage";
import type { Input } from "../KernelDensitySpread.schema";

const { draw, makeElement, timingThemes } = kernelStage;
type Shot = { input?: Input; frame: number; themeName?: string };

function _draw({
  input = KERNEL_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

/** The attributes of every element that carries a `data-*` name. */
function _listTags({
  name,
  ...shot
}: Readonly<Shot & { name: string }>): Array<Record<string, string>> {
  return [..._draw(shot).matchAll(/<\w[^>]*>/g)].flatMap(([tag]) => {
    const attributes = SvgFrames.getSvgAttributes(tag);
    return attributes[name] === undefined ? [] : [attributes];
  });
}

function _listLabels(shot: Readonly<Shot>): string[] {
  return listWordOpacities(_draw(shot)).map(({ label }) => {
    return label;
  });
}

function _listIntensities(shot: Readonly<Shot>): number[] {
  return _listTags({ ...shot, name: "data-cell-intensity" }).map((cell) => {
    return Number(cell["data-cell-intensity"]);
  });
}

/** What the field must be: every point's cone, worked out on its own. */
function _getExpectedField({
  input,
  radius,
}: Readonly<{ input: Input; radius: number }>): number[] {
  const { gridSize, points } = input;
  return Array.from({ length: gridSize ** 2 }, (_, index) => {
    const x = (((index % gridSize) + 0.5) * 100) / gridSize;
    const y = ((Math.floor(index / gridSize) + 0.5) * 100) / gridSize;
    return points.reduce((sum, point) => {
      const share = 1 - Math.hypot(x - point.x, y - point.y) / radius;
      return sum + point.weight * Math.max(0, share);
    }, 0);
  });
}

function _assertField({
  actual,
  expected,
  where,
}: Readonly<{ actual: number[]; expected: number[]; where: string }>): void {
  assert.equal(actual.length, expected.length, where);
  actual.forEach((value, index) => {
    assert.ok(
      Math.abs(value - expected[index]) < 1e-9,
      `${where} cell ${index}: ${value} ${expected[index]}`,
    );
  });
}

test("all points have added their part by f61, and nothing changes until f85", () => {
  timingThemes.forEach((themeName) => {
    KERNEL_INPUT_NAMES.forEach((name) => {
      const input = KERNEL_INPUTS[name];
      const expected = _getExpectedField({
        input,
        radius: input.radii.initial,
      });
      [61, 72, 84.75].forEach((frame) => {
        const actual = _listIntensities({ input, frame, themeName });
        const where = `${name} ${themeName} f${frame}`;
        _assertField({ actual, expected, where });
      });
      const early = _listIntensities({ input, frame: 34.75, themeName });
      assert.ok(
        early.every((value) => {
          return value === 0;
        }),
        `${name} ${themeName}`,
      );
    });
  });
});

test("points add their parts one after the other, in their order", () => {
  // Every point is alone over its own cell, so each cell is one point's part.
  const input: Input = {
    ...KERNEL_INPUTS.default,
    points: [15, 35, 55, 75, 95].map((x, index) => {
      return { id: `p${index}`, x, y: 45, weight: 1 };
    }),
    radii: { initial: 5, final: 6 },
  };
  timingThemes.forEach((themeName) => {
    const parts = getQuarterFrames({ from: 35, to: 61 }).map((frame) => {
      const intensities = _listIntensities({ input, frame, themeName });
      return [1, 3, 5, 7, 9].map((column) => {
        return intensities[40 + column];
      });
    });
    parts.forEach((shares, step) => {
      shares.slice(1).forEach((share, index) => {
        const where = `${themeName} f${35 + step / 4} point ${index + 1}`;
        assert.ok(share === 0 || shares[index] === 1, where);
        assert.ok(share >= (parts[step - 1]?.[index + 1] ?? 0) - 1e-9, where);
      });
    });
  });
});

test("cells and circles have one radius, which moves from f85 to f128", () => {
  timingThemes.forEach((themeName) => {
    (["default", "narrower", "dense"] as const).forEach((name) => {
      const input = KERNEL_INPUTS[name];
      const { initial, final } = input.radii;
      const radii = getQuarterFrames({ from: 84, to: 129 }).map((frame) => {
        const rims = _listTags({
          input,
          frame,
          themeName,
          name: "data-kernel-boundary",
        });
        assert.equal(rims.length, input.points.length);
        const radius = Number(rims[0].r) / 2.8;
        const where = `${name} ${themeName} f${frame}`;
        _assertField({
          actual: _listIntensities({ input, frame, themeName }),
          expected: _getExpectedField({ input, radius }),
          where,
        });
        return radius;
      });
      const where = `${name} ${themeName}`;
      const span = Math.abs(final - initial);
      const progress = radii.map((radius) => {
        return Math.abs(radius - initial) / span;
      });
      assert.ok(progress[0] < 1e-9, where);
      assert.ok(progress[8] > 0, `${where} has set out by f86`);
      assert.ok(Math.abs(progress[176] - 1) < 1e-9, `${where} f128`);
      progress.slice(1).forEach((share, step) => {
        assert.ok(share >= progress[step] - 1e-9, `${where} runs back`);
        assert.ok(share <= 1 + 1e-9, `${where} goes too far`);
      });
    });
  });
});

test("without circles they still explain the opening, and are gone at f85", () => {
  timingThemes.forEach((themeName) => {
    const count = (frame: number): number => {
      const input = KERNEL_INPUTS.changed;
      const name = "data-kernel-boundary";
      return _listTags({ input, frame, themeName, name }).length;
    };
    assert.deepEqual(
      [11.75, 34, 61, 84.75, 85, 100, 150].map(count),
      [0, 3, 3, 3, 0, 0, 0],
      themeName,
    );
  });
  [40, 84, 106, 150].forEach((frame) => {
    assert.deepEqual(
      _listIntensities({ input: KERNEL_INPUTS.changed, frame }),
      _listIntensities({ input: KERNEL_INPUTS.narrower, frame }),
    );
  });
});

test("one cell is marked once the first field stands, with both its values", () => {
  timingThemes.forEach((themeName) => {
    [
      { name: "default", values: ["0.67", "1.33"], x: 292, y: 312 },
      { name: "narrower", values: ["1.33", "0.67"], x: 292, y: 312 },
      { name: "changed", values: ["1.33", "0.67"], x: 292, y: 312 },
    ].forEach(({ name, values, x, y }) => {
      const input = KERNEL_INPUTS[name as keyof typeof KERNEL_INPUTS];
      const where = `${name} ${themeName}`;
      const listMarks = (frame: number) => {
        return _listTags({ input, frame, themeName, name: "data-marked-cell" });
      };
      assert.equal(listMarks(61.75).length, 0, where);
      const [mark] = listMarks(62);
      assert.deepEqual([Number(mark.x), Number(mark.y)], [x, y], where);
      const at84 = _listLabels({ input, frame: 84, themeName });
      assert.ok(at84.includes(values[0]), `${where} ${at84.join(" | ")}`);
      assert.ok(!at84.includes(values[1]), where);
      const at128 = _listLabels({ input, frame: 128, themeName });
      assert.ok(at128.includes(values[0]), where);
      assert.ok(at128.includes(values[1]), `${where} ${at128.join(" | ")}`);
      listWordOpacities(_draw({ input, frame: 70, themeName })).forEach(
        ({ label, opacity }) => {
          assert.ok(opacity >= 0.9, `${where} ${label}`);
        },
      );
    });
  });
});

test("other inputs mark the cell that changes most, or none", () => {
  const getMark = (input: Input) => {
    return _listTags({ input, frame: 150, name: "data-marked-cell" })[0];
  };
  (["dense", "coarse"] as const).forEach((name) => {
    const input = KERNEL_INPUTS[name];
    const [first, last] = [input.radii.initial, input.radii.final].map(
      (radius) => {
        return _getExpectedField({ input, radius });
      },
    );
    const changes = first.map((value, index) => {
      return Math.abs(last[index] - value);
    });
    const most = Math.max(...changes);
    const expected = changes.findIndex((change) => {
      return change > most - 1e-9;
    });
    assert.equal(Number(getMark(input)["data-marked-cell"]), expected, name);
  });
  (["minimum", "alike"] as const).forEach((name) => {
    assert.equal(getMark(KERNEL_INPUTS[name]), undefined, name);
  });
});

test("the second radius is named only when it is reached", () => {
  timingThemes.forEach((themeName) => {
    const listAt = (frame: number): string[] => {
      return _listLabels({ frame, themeName });
    };
    assert.ok(listAt(84.75).includes("15"), themeName);
    assert.ok(!listAt(84.75).includes("→"), themeName);
    [30, 84.75, 90].forEach((frame) => {
      assert.ok(!listAt(frame).includes("30"), `${themeName} f${frame}`);
    });
    ["15", "→", "30", "3"].forEach((label) => {
      assert.ok(listAt(129).includes(label), `${themeName} ${label}`);
    });
    getQuarterFrames({ from: 85, to: 128 }).forEach((frame) => {
      listAt(frame).forEach((label) => {
        const isRadius = /^\d\d\.\d+$/.test(label);
        assert.ok(!isRadius || /^\d\d\.\d$/.test(label), `${label} f${frame}`);
      });
    });
  });
  const small: Input = {
    ...KERNEL_INPUTS.default,
    radii: { initial: 5, final: 9 },
    points: KERNEL_INPUTS.coarse.points,
  };
  getQuarterFrames({ from: 85, to: 100 }).forEach((frame) => {
    const tags = _listTags({ input: small, frame, name: "data-radius-now" });
    assert.match(tags[0]["data-radius-now"], /^\d(\.\d)?$/, `f${frame}`);
  });
});

test("everything rests from f129 until the loop fade", () => {
  timingThemes.forEach((themeName) => {
    KERNEL_INPUT_NAMES.forEach((name) => {
      const input = KERNEL_INPUTS[name];
      const getMarkup = (frame: number): string => {
        return _draw({ input, frame, themeName });
      };
      const settled = getMarkup(129);
      [139.5, 150, 167].forEach((frame) => {
        assert.equal(getMarkup(frame), settled, `${name} ${themeName}`);
      });
    });
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const getComparable = (markup: string): string => {
    return markup.replace(/(id="|url\(#)[^")]*/g, "$1");
  };
  const order = [150, 45, 62, 61, 12, 105, 84, 85, 179, 0, 128, 98];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: KERNEL_INPUTS.default });
    assert.equal(
      getComparable(await tree.draw(element)),
      getComparable(await tree.drawFresh(element)),
    );
  }, Promise.resolve());
});
