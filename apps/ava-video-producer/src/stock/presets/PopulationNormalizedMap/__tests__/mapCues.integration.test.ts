import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { ZONE_SHADE } from "../getZoneShadeFromFraction";
import { MAP_INPUTS, mapStage } from "./mapStage";
import type { Input } from "../PopulationNormalizedMap.schema";

const { draw, getTheme, makeElement, timingThemes, paintThemes } = mapStage;
type Shot = { input?: Input; frame: number; themeName?: string };

const { countLegend, normalizedLegend } = MAP_INPUTS.default.copy;
const UNIT = "per 100 residents";

function _draw({
  input = MAP_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

function _getLabels(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(_draw(shot)).map(({ label }) => {
    return label;
  });
}

function _getInk({ mark, ...shot }: Readonly<Shot & { mark: string }>): Ink[] {
  return getPaintedInkFromMarkup(_draw(shot)).filter(({ data }) => {
    return data[mark] !== undefined;
  });
}

function _getOpacities(shot: Readonly<Shot & { mark: string }>): number[] {
  return _getInk(shot).map(({ opacity }) => {
    return opacity;
  });
}

/** Every quarter frame from one frame to another. */
function _getQuarters({
  from,
  to,
}: Readonly<{ from: number; to: number }>): number[] {
  return Array.from({ length: (to - from) * 4 + 1 }, (_, index) => {
    return from + index / 4;
  });
}

test("the counts stand alone with their own scale until people come in at f38", () => {
  timingThemes.forEach((themeName) => {
    [12, 24, 37.75].forEach((frame) => {
      const labels = _getLabels({ frame, themeName });
      ["4", "3", countLegend, "0 – 5"].forEach((label) => {
        assert.ok(labels.includes(label), `${themeName} f${frame}: ${label}`);
      });
      ["40", "10", "30", "residents", UNIT, normalizedLegend].forEach(
        (label) => {
          assert.ok(!labels.includes(label), `${themeName} f${frame} ${label}`);
        },
      );
    });
    const people = _getLabels({ frame: 38, themeName });
    assert.ok(people.includes("40") && people.includes("10"), themeName);
    assert.ok(people.includes("residents"), themeName);
    const whole = _draw({ frame: 74, themeName });
    assert.equal(_draw({ frame: 70, themeName }), whole, themeName);
  });
});

test("the people stand under the count in one fraction", () => {
  const words = getWordsFromMarkup(_draw({ frame: 74 }));
  const find = (label: string) => {
    return words.find(propEq("label", label))!;
  };
  const [count, people] = [find("4"), find("40")];
  const [rule] = _getInk({ frame: 74, mark: "data-fraction-rule" });
  assert.ok(count.bottom < rule.top && rule.bottom < people.top);
  const getMiddle = ({ left, right }: { left: number; right: number }) => {
    return (left + right) / 2;
  };
  assert.ok(Math.abs(getMiddle(count) - getMiddle(rule)) < 1);
  assert.ok(Math.abs(getMiddle(people) - getMiddle(rule)) < 1);
});

test("count color and count scale stay whole to f74 and leave as one", () => {
  timingThemes.forEach((themeName) => {
    const shades = _getOpacities({
      frame: 74,
      themeName,
      mark: "data-zone-shade",
    });
    const wanted = [4 / 5, 3 / 5].map((fraction) => {
      return ZONE_SHADE.empty + ZONE_SHADE.range * fraction;
    });
    shades.forEach((shade, index) => {
      assert.ok(Math.abs(shade - wanted[index]) < 1e-9, themeName);
    });
    const leaving = _getQuarters({ from: 74, to: 84 }).map((frame) => {
      const markup = _draw({ frame, themeName });
      const ink = getPaintedInkFromMarkup(markup);
      const [zone, scale] = ["data-zone-shade", "data-scale-step"].map(
        (mark) => {
          return ink.flatMap(({ data, opacity }) => {
            return data[mark] === undefined ? [] : [opacity];
          });
        },
      );
      assert.equal(zone.length > 0, scale.length > 0, `${themeName} f${frame}`);
      const left = zone.length > 0 ? zone[0] / wanted[0] : 0;
      const scaleLeft =
        scale.length > 0 ? scale[9] / (ZONE_SHADE.empty + ZONE_SHADE.range) : 0;
      assert.ok(Math.abs(left - scaleLeft) < 1e-9, `${themeName} f${frame}`);
      assert.ok(!markup.includes("0 – 40"), `${themeName} f${frame}`);
      return left;
    });
    leaving.slice(1).forEach((left, index) => {
      assert.ok(left <= leaving[index] + 1e-9, themeName);
    });
    assert.equal(leaving[leaving.length - 1], 0, themeName);
  });
  assert.ok(_getOpacities({ frame: 83, mark: "data-zone-shade" }).length > 0);
});

test("from f84 to f89 there are outlines and no color, scale or rate", () => {
  timingThemes.forEach((themeName) => {
    [84, 87, 89, 89.75].forEach((frame) => {
      const where = `${themeName} f${frame}`;
      ["data-zone-shade", "data-scale-step"].forEach((mark) => {
        assert.deepEqual(_getInk({ frame, themeName, mark }), [], where);
      });
      const labels = _getLabels({ frame, themeName });
      [countLegend, normalizedLegend, "0 – 5", "0 – 40", "30", UNIT].forEach(
        (label) => {
          assert.ok(!labels.includes(label), `${where}: ${label}`);
        },
      );
      assert.ok(_getInk({ frame, themeName, mark: "data-zone-outline" })[0]);
    });
  });
});

test("the bare outlines can be seen under every theme", () => {
  paintThemes.forEach((themeName) => {
    const { surface } = getTheme(themeName).semantic.color;
    const ink = _getInk({ frame: 86, themeName, mark: "data-zone-outline" });
    assert.ok(ink.length > 0, themeName);
    ink.forEach(({ color, opacity }) => {
      const contrast = getPaintedContrast({
        fill: color,
        opacity,
        ground: surface,
      });
      assert.ok(contrast >= 3, `${themeName}: ${contrast}`);
    });
  });
});

test("color, rates, scale, base and unit all come at f90 and then rest", () => {
  timingThemes.forEach((themeName) => {
    const labels = _getLabels({ frame: 90, themeName });
    ["10", "30", normalizedLegend, "0 – 40"].forEach((label) => {
      assert.ok(labels.includes(label), `${themeName}: ${label}`);
    });
    const units = labels.filter((label) => {
      return label === UNIT;
    });
    assert.equal(units.length, 2, themeName);
    const mark = "data-zone-shade";
    const shades = _getOpacities({ frame: 90, themeName, mark });
    [10 / 40, 30 / 40].forEach((fraction, index) => {
      const wanted = ZONE_SHADE.empty + ZONE_SHADE.range * fraction;
      assert.ok(Math.abs(shades[index] - wanted) < 1e-9, themeName);
    });
    const withoutOutlines = (frame: number) => {
      return _draw({ frame, themeName }).replace(
        /<g data-zone-outline.*?<\/g>/g,
        "",
      );
    };
    assert.equal(withoutOutlines(90), withoutOutlines(165), themeName);
    assert.equal(
      _draw({ frame: 98, themeName }),
      _draw({ frame: 165, themeName }),
      themeName,
    );
  });
});

test("every outline gains weight as the rates come, up to f97", () => {
  timingThemes.forEach((themeName) => {
    const getWeights = (frame: number): number[] => {
      const outlines = _draw({ frame, themeName }).matchAll(
        /<g data-zone-outline.*?<\/g>/g,
      );
      return [...outlines].map(([outline]) => {
        return Number(outline.match(/stroke-width="([\d.]+)"/)?.[1]);
      });
    };
    const [before, first, middle, whole, last] = [12, 90, 93, 97, 165].map(
      getWeights,
    );
    assert.equal(before.length, MAP_INPUTS.default.zones.length, themeName);
    assert.deepEqual(first, before, themeName);
    assert.deepEqual(last, whole, themeName);
    whole.forEach((weight, index) => {
      const where = `${themeName} ${before[index]} ${weight}`;
      assert.ok(weight >= before[index] * 1.2, where);
      assert.ok(middle[index] > before[index], where);
      assert.ok(middle[index] <= weight, where);
    });
  });
});

test("each zone keeps one outline in one place on every frame", () => {
  ["classic", "wildest-lines", "reversing-travel"].forEach((themeName) => {
    const getMiddles = (frame: number) => {
      const ink = _getInk({ frame, themeName, mark: "data-zone-outline" });
      return ink.map(({ left, right, top, bottom }) => {
        return [left + right, top + bottom].map(Math.round);
      });
    };
    const first = getMiddles(12);
    assert.ok(first.length > 0, themeName);
    _getQuarters({ from: 36, to: 110 }).forEach((frame) => {
      assert.deepEqual(getMiddles(frame), first, `${themeName} f${frame}`);
    });
  });
});

test("with fractions off the count and its line leave at f118, nothing else", () => {
  const input = MAP_INPUTS.changed;
  timingThemes.forEach((themeName) => {
    const before = getWordsFromMarkup(
      _draw({ input, frame: 117.75, themeName }),
    );
    const after = getWordsFromMarkup(_draw({ input, frame: 118, themeName }));
    const gone = before.filter((word) => {
      return !after.some((other) => {
        return (["label", "left", "top"] as const).every((key) => {
          return other[key] === word[key];
        });
      });
    });
    assert.deepEqual(
      gone.map(({ label }) => {
        return label;
      }),
      ["4", "4"],
      themeName,
    );
    const mark = "data-fraction-rule";
    assert.ok(_getInk({ input, frame: 117, themeName, mark }).length > 0);
    assert.deepEqual(_getInk({ input, frame: 118, themeName, mark }), []);
  });
  const kept = _getInk({ frame: 165, mark: "data-fraction-rule" });
  assert.ok(kept.length > 0);
});

test("the unit names the rate base in one run for every base", () => {
  ([1, 10, 100, 1000] as const).forEach((rateBase) => {
    const input = {
      ...MAP_INPUTS.default,
      rateBase,
      colorDomains: { countMaximum: 5, normalizedMaximum: 400 },
    };
    const units = _getLabels({ input, frame: 120 }).filter((label) => {
      return label === `per ${rateBase} residents`;
    });
    assert.equal(units.length, 2, String(rateBase));
  });
  const labels = _getLabels({ input: MAP_INPUTS.smallerPopulation, frame: 90 });
  assert.ok(labels.includes("20") && labels.includes("30"));
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 37, 90, 89, 12, 118, 117.75, 80, 179, 0, 86, 94];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: MAP_INPUTS.changed });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
