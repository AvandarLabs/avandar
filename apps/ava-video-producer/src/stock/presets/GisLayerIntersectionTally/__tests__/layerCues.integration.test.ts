import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getMarkupWithoutClips, LAYER_INPUTS, layerStage } from "./layerStage";
import type { Input } from "../GisLayerIntersectionTally.schema";

const { draw, getTheme, makeElement, timingThemes } = layerStage;
type Shot = { input?: Input; frame: number; themeName?: string };

function _draw({
  input = LAYER_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

function _getLabels(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(_draw(shot)).map(({ label }) => {
    return label;
  });
}

function _getAllInk(shot: Readonly<Shot>): Ink[] {
  return getPaintedInkFromMarkup(getMarkupWithoutClips(_draw(shot)));
}

function _getInk({ name, ...shot }: Readonly<Shot & { name: string }>): Ink[] {
  return _getAllInk(shot).filter(({ data, opacity }) => {
    return data[name] !== undefined && opacity > 0;
  });
}

function _listValues({
  name,
  ...shot
}: Readonly<Shot & { name: string }>): string[] {
  return [
    ...new Set(
      _getInk({ name, ...shot }).map(({ data }) => {
        return data[name];
      }),
    ),
  ];
}

/** Two trees name their clips differently. */
function _getMarkupWithoutIds(markup: string): string {
  return markup.replace(/(id="|url\(#)[^-")]*-/g, "$1-");
}

/** Every mark that says which homes were chosen, or how many. */
const ANSWERS = ["data-home-ring", "data-home-row-ring", "data-home-amount"];

test("both outlines are open and apart until f36 and lie in place from f60", () => {
  timingThemes.forEach((themeName) => {
    const getBox = ({ frame, id }: { frame: number; id: string }) => {
      const ink = _getInk({ name: "data-map-layer", frame, themeName }).filter(
        ({ data }) => {
          return data["data-map-layer"] === id;
        },
      );
      return getUnion(ink)!;
    };
    ["a", "b"].forEach((id, index) => {
      const side = index ? 1 : -1;
      const inPlace = getBox({ frame: 60, id });
      [14, 35.75].forEach((frame) => {
        const box = getBox({ frame, id });
        const where = `${themeName} ${id} f${frame}`;
        assert.ok(Math.abs(box.left - inPlace.left - side * 24) < 1e-6, where);
        assert.ok(Math.abs(box.top - inPlace.top + side * 18) < 1e-6, where);
      });
      const lefts = Array.from({ length: 101 }, (_, step) => {
        return side * getBox({ frame: 35 + step / 4, id }).left;
      });
      lefts.slice(1).forEach((left, step) => {
        const where = `${themeName} ${id} f${35.25 + step / 4}`;
        assert.ok(left <= lefts[step] + 1e-9, where);
        assert.ok(left >= side * inPlace.left - 1e-9, where);
      });
      assert.ok(lefts[5] < lefts[0], `${themeName} moves after f36`);
      assert.deepEqual(getBox({ frame: 99, id }), inPlace, themeName);
    });
  });
});

test("the outlines are never filled", () => {
  ["default", "changed", "dense"].forEach((name) => {
    [14, 60, 90, 120].forEach((frame) => {
      const input = LAYER_INPUTS[name as keyof typeof LAYER_INPUTS];
      const widths = _getInk({ name: "data-map-layer", input, frame }).filter(
        ({ left, right, top, bottom }) => {
          return right - left > 14 && bottom - top > 14;
        },
      );
      assert.deepEqual(widths, [], `${name} f${frame}`);
    });
  });
});

test("nothing tells the chosen homes or their area before its cue", () => {
  timingThemes.forEach((themeName) => {
    [14, 36, 60, 67.75].forEach((frame) => {
      const ink = _getInk({ name: "data-result-geometry", frame, themeName });
      assert.deepEqual(ink, [], `${themeName} hatch f${frame}`);
    });
    [14, 67, 79.75].forEach((frame) => {
      ANSWERS.forEach((name) => {
        const ink = _getInk({ name, frame, themeName });
        assert.deepEqual(ink, [], `${themeName} ${name} f${frame}`);
      });
      const labels = _getLabels({ frame, themeName });
      assert.ok(!labels.includes("people"), `${themeName} f${frame}`);
    });
  });
});

test("no accent is painted anywhere before the hatch", () => {
  const accent = getTheme("classic").mantine.primaryColor;
  assert.ok(accent);
  [14, 55, 67].forEach((frame) => {
    const { default: input } = LAYER_INPUTS;
    const hold = _getAllInk({ input, frame: 120 });
    const ring = hold.find(({ data }) => {
      return data["data-home-ring"] !== undefined;
    })!;
    const early = _getAllInk({ input, frame });
    assert.ok(ring.color.length > 0);
    assert.ok(
      early.every(({ color }) => {
        return color !== ring.color;
      }),
      `f${frame}`,
    );
  });
});

test("the hatch comes at f68 and is whole at f79", () => {
  timingThemes.forEach((themeName) => {
    const getOpacity = (frame: number): number => {
      const markup = _draw({ frame, themeName });
      const group = markup.match(/<g[^>]*data-result-geometry="[^"]*"[^>]*>/);
      return Number(group?.[0].match(/ opacity="([^"]*)"/)?.[1] ?? 1);
    };
    assert.ok(getOpacity(68) > 0, themeName);
    assert.ok(getOpacity(68) < 0.6, themeName);
    assert.equal(getOpacity(79), 1, themeName);
  });
});

test("map and list ring the same homes on f80, with what each one adds", () => {
  const { default: people, difference, changed, dense } = LAYER_INPUTS;
  const cases = [
    { input: people, ids: ["h2"], amounts: ["3"] },
    { input: difference, ids: ["h1"], amounts: ["2"] },
    { input: changed, ids: ["h1"], amounts: ["1"] },
    {
      input: dense,
      ids: dense.households.map(({ id }) => {
        return id;
      }),
      amounts: dense.households.map(() => {
        return "8";
      }),
    },
  ];
  cases.forEach(({ input, ids, amounts }) => {
    timingThemes.forEach((themeName) => {
      ["data-home-ring", "data-home-row-ring"].forEach((name) => {
        const values = _listValues({ name, input, frame: 80, themeName });
        assert.deepEqual(values, ids, `${themeName} ${name}`);
        assert.deepEqual(
          _getInk({ name, input, frame: 80, themeName }),
          _getInk({ name, input, frame: 165, themeName }),
          `${themeName} ${name}`,
        );
      });
      const markup = _draw({ input, frame: 80, themeName });
      const shown = [
        ...markup.matchAll(/data-home-amount="[^"]*" data-amount="(\d+)"/g),
      ].map(([, amount]) => {
        return amount;
      });
      assert.deepEqual(shown, amounts, themeName);
      listWordOpacities(markup).forEach(({ label, opacity }) => {
        assert.ok(opacity >= 0.9, `${themeName} ${label} ${opacity}`);
      });
    });
  });
});

test("both totals come whole on f100, each with its words and its unit", () => {
  timingThemes.forEach((themeName) => {
    const early = _getLabels({ frame: 99.75, themeName });
    ["Selected", "All supplied", "8"].forEach((label) => {
      assert.ok(!early.includes(label), `${themeName} ${label}`);
    });
    const words = listWordOpacities(_draw({ frame: 100, themeName }));
    const labels = words.map(({ label }) => {
      return label;
    });
    ["Selected", "All supplied", "8"].forEach((label) => {
      assert.ok(labels.includes(label), `${themeName} ${label}`);
    });
    // Over the amounts in the list, and beside each of the two totals.
    const units = labels.filter((label) => {
      return label === "people";
    });
    assert.equal(units.length, 3, themeName);
    words.forEach(({ label, opacity }) => {
      assert.ok(opacity >= 0.9, `${themeName} ${label}`);
    });
  });
});

test("a total stands beside its unit and under its words", () => {
  const words = getWordsFromMarkup(_draw({ frame: 120 }));
  const getWord = ({ label, isLeft }: { label: string; isLeft: boolean }) => {
    return words.find((word) => {
      return (
        word.label === label && word.top > 494 && isLeft === word.left < 480
      );
    })!;
  };
  [
    { name: "Selected", count: "3", isLeft: true },
    { name: "All supplied", count: "8", isLeft: false },
  ].forEach(({ name, count, isLeft }) => {
    const [title, figure, unit] = [name, count, "people"].map((label) => {
      return getWord({ label, isLeft });
    });
    assert.ok(Math.abs(title.left - figure.left) < 3, name);
    assert.ok(figure.top > title.bottom, name);
    assert.ok(figure.top - title.bottom < 32, name);
    assert.ok(unit.left - figure.right < 40, name);
    assert.ok(unit.bottom <= figure.bottom + 4, name);
  });
});

test("areas that do not meet choose no home and count 0", () => {
  const input = LAYER_INPUTS.noneChosen;
  timingThemes.forEach((themeName) => {
    [80, 99, 120].forEach((frame) => {
      ANSWERS.forEach((name) => {
        assert.deepEqual(_getInk({ name, input, frame, themeName }), []);
      });
    });
    const labels = _getLabels({ input, frame: 100, themeName });
    assert.ok(labels.includes("0") && labels.includes("8"), themeName);
  });
});

test("a line from a home to its number is never in the accent", () => {
  const ring = _getInk({ name: "data-home-ring", frame: 120 })[0].color;
  ["default", "scattered", "dense"].forEach((name) => {
    const input = LAYER_INPUTS[name as keyof typeof LAYER_INPUTS];
    Array.from({ length: 84 }, (_, step) => {
      return 12 + 2 * step;
    }).forEach((frame) => {
      const lines = _getInk({ name: "data-home-line", input, frame });
      assert.ok(lines.length > 0, name);
      lines.forEach(({ color }) => {
        assert.notEqual(color, ring, `${name} f${frame}`);
      });
    });
  });
});

test("switched off, the outlines stay until the totals and then leave", () => {
  const input = { ...LAYER_INPUTS.default, showLayerOutlines: false };
  timingThemes.forEach((themeName) => {
    [14, 60, 99.75].forEach((frame) => {
      assert.deepEqual(
        _getInk({ name: "data-map-layer", input, frame, themeName }),
        _getInk({ name: "data-map-layer", frame, themeName }),
        `${themeName} f${frame}`,
      );
    });
    assert.deepEqual(
      _getInk({ name: "data-map-layer", input, frame: 120, themeName }),
      [],
      themeName,
    );
  });
});

test("everything rests from f115 on", () => {
  timingThemes.forEach((themeName) => {
    ["default", "changed", "dense"].forEach((name) => {
      const input = LAYER_INPUTS[name as keyof typeof LAYER_INPUTS];
      const settled = _draw({ input, frame: 115, themeName });
      [138, 150, 167].forEach((frame) => {
        assert.equal(_draw({ input, frame, themeName }), settled, themeName);
      });
    });
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 38, 80, 79, 12, 100, 60, 39, 179, 0, 104, 70];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: LAYER_INPUTS.changed });
    const [seeked, fresh] = [
      await tree.draw(element),
      await tree.drawFresh(element),
    ].map(_getMarkupWithoutIds);
    assert.equal(seeked, fresh);
  }, Promise.resolve());
});
