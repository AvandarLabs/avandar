import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { SETBACK_INPUTS, setbackStage } from "./setbackStage";
import type { Input } from "../ParcelSetbackInset.schema";

type Shot = { input?: Input; frame: number; themeName?: string };
type Named = Shot & { name: string };
type Rect = { x: number; y: number; width: number; height: number };

const { draw, timingThemes } = setbackStage;
const VISIBLE = 0.02;
/** The canvas length of one unit of the input. */
const UNIT = 3.4;
const EMPTY = "No remaining envelope";

function _draw({
  input = SETBACK_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

function _getInk({ name, ...shot }: Readonly<Named>): Ink[] {
  return getPaintedInkFromMarkup(_draw(shot)).filter(({ data, opacity }) => {
    return data[name] !== undefined && opacity > VISIBLE;
  });
}

function _getLabels(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(_draw(shot)).map(({ label }) => {
    return label;
  });
}

function _getSizes(shot: Readonly<Shot>): string[] {
  return _getLabels(shot).filter((label) => {
    return label.includes(" × ");
  });
}

/** The exact boxes that carry a `data-*` name in a smooth theme. */
function _getRects({ name, ...shot }: Readonly<Named>): Record<string, Rect> {
  const tags = _draw(shot).match(/<rect[^>]*>/g) ?? [];
  const named = tags.flatMap((tag) => {
    const id = new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1];
    const [x, y, width, height] = ["x", "y", "width", "height"].map((key) => {
      return Number(new RegExp(` ${key}="([^"]*)"`).exec(tag)?.[1]);
    });
    return id === undefined ? [] : [[id, { x, y, width, height }]];
  });
  return Object.fromEntries(named);
}

/** How far one box lies inside another on its four sides. */
function _getInsets([outer, inner]: readonly [Rect, Rect]): number[] {
  return [
    inner.x - outer.x,
    inner.y - outer.y,
    outer.x + outer.width - inner.x - inner.width,
    outer.y + outer.height - inner.y - inner.height,
  ];
}

function _assertClose([value, expected]: readonly [number, number]): void {
  assert.ok(Math.abs(value - expected) < 1e-6, `${value} ${expected}`);
}

/** Two trees name their hatches differently. */
function _getMarkupWithoutIds(markup: string): string {
  return markup.replace(/(id="|url\(#)[^")]*/g, "$1");
}

test("plots, names and only the first sizes stand before anything is left out", () => {
  timingThemes.forEach((themeName) => {
    const name = "data-original-parcel";
    assert.deepEqual(_getInk({ name, frame: 11.75, themeName }), []);
    assert.deepEqual(_getSizes({ frame: 11.75, themeName }), []);
    [14, 38, 39, 60, 75, 75.75].forEach((frame) => {
      const where = `${themeName} f${frame}`;
      assert.ok(_getInk({ name, frame, themeName }).length >= 2, where);
      const labels = _getLabels({ frame, themeName });
      ["Plot A", "Plot B", "4"].forEach((label) => {
        assert.ok(labels.includes(label), `${where} ${label}`);
      });
      assert.deepEqual(_getSizes({ frame, themeName }), ["35 × 60", "35 × 60"]);
    });
    ["data-envelope", "data-setback-hatch", "data-dimension-ticks"].forEach(
      (part) => {
        const early = _getInk({ name: part, frame: 38.75, themeName });
        assert.deepEqual(early, [], `${themeName} ${part}`);
      },
    );
  });
});

test("one scale draws plots, what is left and the building in true proportion", () => {
  Object.values(SETBACK_INPUTS).forEach((input) => {
    [39, 75, 123].forEach((frame) => {
      const outer = _getRects({ name: "data-original-parcel", input, frame });
      const inner = _getRects({ name: "data-envelope", input, frame });
      input.parcels.forEach(({ id, width, height }) => {
        _assertClose([outer[id].width, width * UNIT]);
        _assertClose([outer[id].height, height * UNIT]);
        if (frame >= 75 && inner[id]) {
          _assertClose([inner[id].width, (width - 2 * input.setback) * UNIT]);
          _assertClose([inner[id].height, (height - 2 * input.setback) * UNIT]);
        }
      });
      const origins = input.parcels.flatMap(({ id, x, y }) => {
        return [outer[id].x - x * UNIT, outer[id].y - y * UNIT];
      });
      origins.forEach((origin, index) => {
        _assertClose([origin, origins[index % 2]]);
      });
    });
    const [building] = Object.values(
      _getRects({ name: "data-structure-footprint", input, frame: 123 }),
    );
    const [plot] = Object.values(
      _getRects({ name: "data-original-parcel", input, frame: 123 }),
    );
    const { centerX, centerY } = input.placement;
    _assertClose([building.width, input.structure.width * UNIT]);
    _assertClose([building.height, input.structure.height * UNIT]);
    _assertClose([
      building.x + building.width / 2 - plot.x,
      (centerX - input.parcels[0].x) * UNIT,
    ]);
    _assertClose([
      building.y + building.height / 2 - plot.y,
      (centerY - input.parcels[0].y) * UNIT,
    ]);
  });
});

test("the inner line leaves the outline on all four sides alike and never turns back", () => {
  timingThemes.forEach((themeName) => {
    const steps = getQuarterFrames({ from: 39, to: 76 }).map((frame) => {
      const shot = { frame, themeName };
      const outer = _getRects({ name: "data-original-parcel", ...shot }).b;
      const inner = _getRects({ name: "data-envelope", ...shot }).b;
      const insets = _getInsets([outer, inner ?? outer]);
      insets.forEach((inset) => {
        _assertClose([inset, insets[0]]);
      });
      return insets[0];
    });
    steps.slice(1).forEach((step, index) => {
      assert.ok(step >= steps[index] - 1e-9, `${themeName} ${index}`);
    });
    assert.ok(steps[2] > 0, `${themeName} answers its cue`);
    const middle = steps[72];
    assert.ok(middle > 1 && middle < 4 * UNIT - 0.2, `${themeName} ${middle}`);
    _assertClose([steps[144], 4 * UNIT]);
    _assertClose([steps[148], 4 * UNIT]);
  });
});

test("the hatch fills exactly what lies between the two lines", () => {
  getQuarterFrames({ from: 39.5, to: 76 }).forEach((frame) => {
    const outer = _getRects({ name: "data-original-parcel", frame }).b;
    const inner = _getRects({ name: "data-envelope", frame }).b;
    const [, path] =
      /data-setback-hatch="b"[^>]* d="([^"]*)"/.exec(_draw({ frame })) ?? [];
    const numbers = (path.match(/-?[\d.]+(e-?\d+)?/g) ?? []).map(Number);
    [outer, inner].forEach(({ x, y, width, height }, index) => {
      const corners = numbers.slice(8 * index, 8 * index + 8);
      assert.equal(Math.min(...corners.filter(_isEven)), x);
      assert.equal(Math.min(...corners.filter(_isOdd)), y);
      _assertClose([Math.max(...corners.filter(_isEven)), x + width]);
      _assertClose([Math.max(...corners.filter(_isOdd)), y + height]);
    });
  });
});

test("a line measures the distance on every side as the inner line moves", () => {
  [45, 60, 75, 123].forEach((frame) => {
    const outer = _getRects({ name: "data-original-parcel", frame }).a;
    const inner = _getRects({ name: "data-envelope", frame }).a;
    const [, group] =
      /data-dimension-ticks="a"[^>]*>(.*?)<\/g>/.exec(_draw({ frame })) ?? [];
    const lines = [
      ...group.matchAll(
        / x1="([^"]*)" y1="([^"]*)" x2="([^"]*)" y2="([^"]*)"/g,
      ),
    ]
      .map(([, ...ends]) => {
        return ends.map(Number);
      })
      .map(([x1, y1, x2, y2]) => {
        return Math.hypot(x2 - x1, y2 - y1);
      });
    assert.ok(lines.length >= 4);
    lines.forEach((line) => {
      _assertClose([line, inner.x - outer.x]);
    });
  });
});

test("each plot gets its answer in its own row and turn", () => {
  timingThemes.forEach((themeName) => {
    const first = ["35 × 60", "35 × 60"];
    const getSizes = (frame: number): string[] => {
      return _getSizes({ frame, themeName }).sort().reverse();
    };
    assert.deepEqual(getSizes(75.75), first, themeName);
    assert.deepEqual(getSizes(76), [...first, "27 × 52"], themeName);
    assert.deepEqual(getSizes(102), [...first, "27 × 52", "27 × 52"]);
  });
  const words = getWordsFromMarkup(_draw({ frame: 102 }));
  ["Plot A", "Plot B"].forEach((plot, index) => {
    const name = words.find(({ label }) => {
      return label === plot;
    })!;
    const [before, after] = ["35 × 60", "27 × 52"].map((size) => {
      return words.filter(({ label }) => {
        return label === size;
      })[index];
    });
    assert.ok(Math.abs(before.top - after.top) < 1, plot);
    assert.ok(before.top > name.top && before.top - name.top < 40, plot);
    assert.ok(after.left > before.right, plot);
  });
});

test("the building is drawn in its place, as an outline first and then solid", () => {
  const name = "data-structure-footprint";
  timingThemes.forEach((themeName) => {
    [14, 60, 84, 102, 102.75].forEach((frame) => {
      const where = `${themeName} f${frame}`;
      assert.deepEqual(_getInk({ name, frame, themeName }), [], where);
      const labels = _getLabels({ frame, themeName });
      assert.ok(!labels.includes("20 × 24"), where);
    });
    const outline = _getInk({
      name: "data-structure-outline",
      frame: 104,
      themeName,
    });
    assert.ok(outline.length > 0, themeName);
    assert.ok(_getLabels({ frame: 103, themeName }).includes("20 × 24"));
    assert.ok(
      _getLabels({ frame: 103, themeName }).includes("Demo service kiosk"),
    );
    assert.deepEqual(_getInk({ name, frame: 110, themeName }), [], themeName);
    const [solid] = _getInk({ name, frame: 122, themeName });
    assert.equal(solid.opacity, 1, themeName);
  });
  const boxes = getQuarterFrames({ from: 112.5, to: 124 }).map((frame) => {
    return _getRects({ name, frame }).b;
  });
  boxes.forEach((box) => {
    assert.deepEqual(box, boxes[0]);
  });
});

test("a plot without anything left keeps its outline, is hatched in full and says so", () => {
  const input = SETBACK_INPUTS.emptyWithSizes;
  const outer = _getRects({ name: "data-original-parcel", input, frame: 14 }).a;
  [75, 90, 165].forEach((frame) => {
    const shot = { input, frame };
    assert.equal(_getRects({ name: "data-envelope", ...shot }).a, undefined);
    assert.deepEqual(
      _getRects({ name: "data-original-parcel", ...shot }).a,
      outer,
    );
    const markup = _draw(shot);
    assert.match(markup, /data-setback-hatch="a"/);
    assert.doesNotMatch(markup, /data-dimension-ticks="a"/);
  });
  assert.ok(!_getLabels({ input, frame: 75.75 }).includes(EMPTY));
  const words = getWordsFromMarkup(_draw({ input, frame: 76 }));
  const [empty, rest, plotB] = [EMPTY, "0 × 52", "Plot B"].map((text) => {
    return words.find(({ label }) => {
      return label === text;
    })!;
  });
  assert.ok(empty.top >= rest.bottom && empty.bottom < plotB.top);
  const labels = _getLabels({ input, frame: 165 });
  assert.equal(
    labels.filter((label) => {
      return label === EMPTY;
    }).length,
    1,
  );
});

test("without a distance there is one line and no hatch", () => {
  const input = SETBACK_INPUTS.noDistance;
  [39, 60, 123].forEach((frame) => {
    const markup = _draw({ input, frame });
    assert.doesNotMatch(
      markup,
      /data-(envelope|setback-hatch|dimension-ticks)=/,
    );
    assert.equal(markup.match(/data-original-parcel=/g)?.length, 2);
    assert.doesNotMatch(markup, /<pattern/);
  });
  assert.equal(_getSizes({ input, frame: 123 }).length, 5);
});

test("the sizes switch hides sizes and measure lines only", () => {
  const off = SETBACK_INPUTS.changed;
  const on = SETBACK_INPUTS.emptyWithSizes;
  [14, 60, 80, 123].forEach((frame) => {
    const markup = _draw({ input: off, frame });
    assert.deepEqual(_getSizes({ input: off, frame }), [], `f${frame}`);
    assert.doesNotMatch(markup, /data-dimension-ticks=/);
    const labels = _getLabels({ input: on, frame }).filter((label) => {
      return !label.includes(" × ");
    });
    assert.deepEqual(_getLabels({ input: off, frame }), labels, `f${frame}`);
    ["data-original-parcel", "data-envelope"].forEach((name) => {
      assert.deepEqual(
        _getRects({ name, input: off, frame }),
        _getRects({ name, input: on, frame }),
      );
    });
  });
});

test("the picture is settled by f150 at tempo 0.8 and holds to the end", () => {
  const settled = _draw({ frame: 123 });
  [135, 150, 165, 179].forEach((frame) => {
    assert.equal(_draw({ frame }), settled, `f${frame}`);
  });
});

test("any order of frames in one mounted picture gives the same picture", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 47, 90, 71, 12, 104, 60, 39, 179, 0, 113, 76];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const input = SETBACK_INPUTS.emptyWithSizes;
    const element = setbackStage.makeElement({ frame, input });
    const [seeked, fresh] = [
      await tree.draw(element),
      await tree.drawFresh(element),
    ].map(_getMarkupWithoutIds);
    assert.equal(seeked, fresh);
  }, Promise.resolve());
});

/** The places of the numbers across and down in a list of points. */
function _isEven(_value: number, index: number): boolean {
  return index % 2 === 0;
}
function _isOdd(_value: number, index: number): boolean {
  return index % 2 === 1;
}
