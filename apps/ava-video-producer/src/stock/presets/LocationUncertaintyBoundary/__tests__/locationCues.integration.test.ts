import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { SvgAttributes } from "../../../../../tests/helpers/SvgAttributes";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { LOCATION_INPUTS, locationStage } from "./locationStage";
import type { Input } from "../LocationUncertaintyBoundary.schema";

const { draw, makeElement, timingThemes } = locationStage;
type Shot = { input?: Input; frame: number; themeName?: string };

function _draw({
  input = LOCATION_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

function _getLabels(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(_draw(shot)).map(prop("label"));
}

function _getInk({ name, ...shot }: Readonly<Shot & { name: string }>): Ink[] {
  return getPaintedInkFromMarkup(_draw(shot)).filter(({ data, opacity }) => {
    return data[name] !== undefined && opacity > 0;
  });
}

/** Radius and center of the focused circle, or undefined without one. */
function _getCircle({
  id = "b",
  ...shot
}: Readonly<Shot & { id?: string }>): number[] | undefined {
  const tag = _draw(shot).match(
    new RegExp(`<circle[^>]*data-footprint="${id}"[^>]*>`),
  )?.[0];
  return tag
    ? ["cx", "cy", "r"].map((name) => {
        return SvgAttributes.getNumberFromMarkup({ attributes: tag, name });
      })
    : undefined;
}

const FOOTER = ["Wholly inside one district", "Assignment unresolved"];
const ANSWERS = ["data-answer", "data-possibility", "data-accounting-bracket"];

test("no answer is painted before f74 and all of them are at f74", () => {
  timingThemes.forEach((themeName) => {
    ANSWERS.forEach((name) => {
      [14, 39, 60, 73, 73.75].forEach((frame) => {
        const ink = _getInk({ name, frame, themeName });
        assert.deepEqual(ink, [], `${themeName} ${name} f${frame}`);
      });
      const ink = _getInk({ name, frame: 74, themeName });
      assert.ok(ink.length > 0, `${themeName} ${name}`);
    });
    const before = _getLabels({ frame: 73.75, themeName });
    assert.ok(!before.includes("?"), themeName);
    assert.ok(!before.includes("Possible districts"), themeName);
    const at74 = _getLabels({ frame: 74, themeName });
    assert.ok(at74.includes("?"), themeName);
    assert.ok(at74.includes("Possible districts"), themeName);
  });
});

test("answers and counts can be read on the frame they come", () => {
  timingThemes.forEach((themeName) => {
    [74, 102].forEach((frame) => {
      const where = `${themeName} f${frame}`;
      const words = listWordOpacities(_draw({ frame, themeName }));
      assert.ok(words.length > 0, where);
      words.forEach(({ label, opacity }) => {
        assert.ok(opacity >= 0.9, `${where} ${label} ${opacity}`);
      });
    });
    ANSWERS.forEach((name) => {
      assert.deepEqual(
        _getInk({ name, frame: 74, themeName }),
        _getInk({ name, frame: 165, themeName }),
        `${themeName} ${name}`,
      );
    });
  });
});

test("the counts of all records come together at f102", () => {
  timingThemes.forEach((themeName) => {
    [14, 74, 101.75].forEach((frame) => {
      const labels = _getLabels({ frame, themeName });
      assert.deepEqual(_getInk({ name: "data-count", frame, themeName }), []);
      [...FOOTER, "All supplied records"].forEach((label) => {
        assert.ok(!labels.includes(label), `${themeName} f${frame} ${label}`);
      });
    });
    const markup = _draw({ frame: 102, themeName });
    const counts = [...markup.matchAll(/data-count="(\d+)"/g)].map(
      ([, count]) => {
        return Number(count);
      },
    );
    assert.deepEqual(counts, [2, 1, 3], themeName);
    const labels = _getLabels({ frame: 102, themeName });
    assert.ok(labels.includes(FOOTER[0]) && labels.includes(FOOTER[1]));
  });
});

test("the circles grow around fixed centers from f39 and are whole at f73", () => {
  timingThemes.forEach((themeName) => {
    assert.equal(_getCircle({ frame: 38.75, themeName }), undefined, themeName);
    const radii = Array.from({ length: 35 }, (_, index) => {
      const circle = _getCircle({ frame: 39 + index, themeName });
      assert.ok(circle, `${themeName} f${39 + index}`);
      assert.ok(Math.abs(circle[0] - 222.8) < 1e-9, themeName);
      assert.ok(Math.abs(circle[1] - 338) < 1e-9, themeName);
      return circle[2];
    });
    radii.slice(1).forEach((radius, index) => {
      assert.ok(radius >= radii[index], `${themeName} f${40 + index}`);
    });
    assert.ok(radii[0] > 0 && radii[0] < 14.4, themeName);
    assert.ok(Math.abs(radii[34] - 28.8) < 1e-9, themeName);
  });
});

test("the radius line is as long as the circle's radius on every frame", () => {
  timingThemes.forEach((themeName) => {
    [45, 60, 73, 120].forEach((frame) => {
      const radius = _getCircle({ frame, themeName })![2];
      ["data-radius-line", "data-radius-key"].forEach((name) => {
        const line = _draw({ frame, themeName }).match(
          new RegExp(`${name}="([^"]*)"`),
        );
        assert.ok(line, `${themeName} f${frame} ${name}`);
        assert.ok(Math.abs(Number(line[1]) - radius) < 1e-9, name);
      });
    });
    assert.deepEqual(
      _getInk({ name: "data-radius-line", frame: 38.75, themeName }),
      [],
    );
  });
  assert.ok(!_getLabels({ frame: 38.75 }).includes("8"));
  assert.ok(_getLabels({ frame: 73 }).includes("8"));
});

test("the border lights up only where the circle of the frame reaches it", () => {
  timingThemes.forEach((themeName) => {
    Array.from({ length: 36 }, (_, index) => {
      return 38 + index;
    }).forEach((frame) => {
      const radius = _getCircle({ frame, themeName })?.[2] ?? 0;
      const box = getUnion(_getInk({ name: "data-contact", frame, themeName }));
      const where = `${themeName} f${frame}`;
      assert.equal(box !== undefined, radius >= 7.2, where);
      if (box) {
        const half = Math.sqrt(Math.max(0, radius ** 2 - 7.2 ** 2));
        const reach = Math.max(half, 4) + 4;
        assert.ok(box.top >= 338 - reach && box.bottom <= 338 + reach, where);
        assert.ok(box.bottom - box.top >= 2 * half - 1, where);
        assert.ok(box.left > 220 && box.right < 240, where);
      }
    });
  });
});

test("a line, a point, several parts or nothing, as the circle meets it", () => {
  const getKinds = (input: Input) => {
    return [
      ..._draw({ input, frame: 120 }).matchAll(/data-contact="([^"]*)"/g),
    ].map(([, kind]) => {
      return kind;
    });
  };
  assert.deepEqual(getKinds(LOCATION_INPUTS.default), ["line"]);
  assert.deepEqual(getKinds(LOCATION_INPUTS.touching), ["point"]);
  assert.deepEqual(getKinds(LOCATION_INPUTS.contained), []);
  assert.deepEqual(getKinds(LOCATION_INPUTS.outside), []);
  assert.equal(getKinds(LOCATION_INPUTS.hollow).length, 3);
});

test("the answer follows the whole circle, whatever is shown of the others", () => {
  const getCounts = (input: Input) => {
    return [
      ..._draw({ input, frame: 120 }).matchAll(/data-count="(\d+)"/g),
    ].map(([, count]) => {
      return Number(count);
    });
  };
  assert.deepEqual(getCounts(LOCATION_INPUTS.contained), [3, 0, 3]);
  assert.deepEqual(getCounts(LOCATION_INPUTS.touching), [2, 1, 3]);
  assert.deepEqual(getCounts(LOCATION_INPUTS.outside), [2, 1, 3]);
  const hidden = { ...LOCATION_INPUTS.default, showOtherFootprints: false };
  assert.deepEqual(getCounts(hidden), [2, 1, 3]);
  assert.equal(_getCircle({ input: hidden, frame: 120, id: "a" }), undefined);
  assert.deepEqual(
    _getLabels({ input: hidden, frame: 120 }),
    _getLabels({ frame: 120 }),
  );
  const outside = _draw({ input: LOCATION_INPUTS.outside, frame: 120 });
  assert.doesNotMatch(outside, /data-is-possible="true"/);
});

test("without a radius there is a point and no circle or radius line", () => {
  const input = LOCATION_INPUTS.changed;
  [39, 60, 73, 120].forEach((frame) => {
    const markup = _draw({ input, frame });
    assert.doesNotMatch(markup, /data-(footprint|radius-line|radius-key)=/);
    assert.match(markup, /data-nominal-pin="a"/);
  });
  // Three records in two districts, and no radius of 0 beside them.
  assert.ok(!_getLabels({ input, frame: 73 }).includes("0"));
});

test("every record has one number of its own beside its name", () => {
  const markup = _draw({ frame: 60 });
  assert.equal(markup.match(/data-record-number=/g)?.length, 3);
  const numbers = _getLabels({ frame: 60 }).filter((label) => {
    return /^\d$/.test(label);
  });
  // Three records, two districts, and the radius of 8.
  assert.deepEqual(numbers.sort(), ["1", "1", "2", "2", "3", "8"]);
});

test("empty cells wait for the answers and everything rests in the end", () => {
  timingThemes.forEach((themeName) => {
    const cells = _draw({ frame: 14, themeName }).match(/data-answer-cell=/g);
    assert.equal(cells?.length, 5, themeName);
    assert.equal(
      _draw({ frame: 120, themeName }),
      _draw({ frame: 165, themeName }),
      themeName,
    );
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 38, 74, 73, 12, 102, 60, 39, 179, 0, 101, 45];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: LOCATION_INPUTS.dense });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
