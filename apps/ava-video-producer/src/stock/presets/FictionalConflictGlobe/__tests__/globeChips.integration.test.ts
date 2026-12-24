import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { projectGlobePoint } from "../../../geography/projectGlobePoint/projectGlobePoint";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  getDistance,
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getDataValues,
  getLongitudeFromMarkup,
  getMarksFromMarkup,
  GLOBE_INPUTS,
  globeStage,
  PAINT_THEMES,
  type MarkReading,
} from "./globeStage";
import type { Input } from "../FictionalConflictGlobe.schema";

const { draw } = globeStage;
const HOLD = 150;

/** The same cases without the grid, which only makes many frames slow. */
function _withoutGrid(input: Input): Input {
  return { ...input, showGraticule: false };
}

function _getInkOf({
  ink,
  name,
  id,
}: Readonly<{ ink: readonly Ink[]; name: string; id: string }>) {
  return getUnion(
    ink.filter(({ data }) => {
      return data[name] === id;
    }),
  );
}

function _getCenter({ left, right, top, bottom }: Readonly<Box>) {
  return { x: (left + right) / 2, y: (top + bottom) / 2 };
}

/** Checks that the link of one mark runs over no other mark. */
function _checkLink({
  ink,
  mark,
  marks,
  where,
}: Readonly<{
  ink: readonly Ink[];
  mark: MarkReading;
  marks: readonly MarkReading[];
  where: string;
}>): void {
  const link = _getInkOf({ ink, name: "data-leader", id: mark.id });
  assert.ok(link, `${where}: a link`);
  marks
    .filter((other) => {
      return Math.hypot(other.x - mark.x, other.y - mark.y) >= 20;
    })
    .forEach(({ id }) => {
      const cross = _getInkOf({ ink, name: "data-incident-id", id });
      assert.ok(cross && getDistance(link, cross) > 0, `${where}: crossed`);
    });
}

/** Checks that one chip keeps clear of every word but its own number. */
function _checkWords({
  box,
  markup,
  where,
}: Readonly<{ box: Box; markup: string; where: string }>): void {
  const center = _getCenter(box);
  getDrawnStockPaintFromMarkup(markup)
    .texts.map(getLetterBoxFromDrawnText)
    .filter((text) => {
      const middle = _getCenter(text);
      return (
        text.right > text.left &&
        Math.hypot(middle.x - center.x, middle.y - center.y) > 9
      );
    })
    .forEach((text) => {
      const gap = getDistance(box, text);
      assert.ok(gap >= 4, `${where}: ${gap} to ${JSON.stringify(text)}`);
    });
}

/** Checks every mark, chip and link of one frame. */
function _checkFrame({
  input,
  frame,
  themeName,
}: Readonly<{ input: Input; frame: number; themeName?: string }>): void {
  const markup = draw({ frame, input, themeName });
  const where = `${themeName ?? "classic"} f${frame}`;
  const ink = getPaintedInkFromMarkup(markup);
  const marks = getMarksFromMarkup(markup);
  const chipIds = getDataValues(markup, "data-chip");
  if (input.incidents !== GLOBE_INPUTS.crowdedLimb.incidents) {
    assert.deepEqual(chipIds, marks.map(prop("id")), where);
  }
  const chips = marks.flatMap((mark) => {
    const box = _getInkOf({ ink, name: "data-chip", id: mark.id });
    return box ? [{ mark, box }] : [];
  });
  chips.forEach(({ mark, box }, index) => {
    const name = `${where} ${mark.id}`;
    const center = _getCenter(box);
    const reach = Math.hypot(center.x - mark.x, center.y - mark.y);
    assert.ok(reach <= 32.5, `${name}: ${reach} from its mark`);
    assert.ok(box.right <= 606 && box.left >= 0, `${name}: off the list`);
    assert.ok(box.right - box.left <= 21, `${name}: ${JSON.stringify(box)}`);
    marks.forEach((other) => {
      const cross = _getInkOf({ ink, name: "data-incident-id", id: other.id });
      assert.ok(cross);
      const gap = getDistance(box, cross);
      assert.ok(gap >= 4, `${name}: ${gap} to the mark of ${other.id}`);
    });
    chips.slice(index + 1).forEach(({ box: other, mark: { id } }) => {
      const gap = getDistance(box, other);
      assert.ok(gap >= 4, `${name}: ${gap} to the chip of ${id}`);
    });
    _checkWords({ box, markup, where: name });
    _checkLink({ ink, mark, marks, where: name });
  });
}

test("every front mark stands at its place and no rear case has one", () => {
  Object.entries(GLOBE_INPUTS).forEach(([name, input]) => {
    Array.from({ length: 41 }, (_, index) => {
      return 30 + index * 3;
    }).forEach((frame) => {
      const markup = draw({ frame, input });
      const centerLongitude = getLongitudeFromMarkup(markup);
      const expected = input.incidents.flatMap((incident) => {
        const point = projectGlobePoint({
          ...incident,
          centerLongitude,
          centerLatitude: 0,
          radius: 195,
        });
        return point.visible
          ? [{ id: incident.id, x: 390 + point.x, y: 285 + point.y }]
          : [];
      });
      const marks = getMarksFromMarkup(markup);
      assert.deepEqual(marks.map(prop("id")), expected.map(prop("id")), name);
      marks.forEach(({ x, y }, index) => {
        const { x: placeX, y: placeY } = expected[index];
        assert.ok(Math.hypot(x - placeX, y - placeY) <= 1, `${name} f${frame}`);
      });
    });
  });
});

test("a chip and a link name each front mark in the held view", () => {
  const { withoutLabels: _withoutLabels, ...labeled } = GLOBE_INPUTS;
  Object.values(labeled).forEach((input) => {
    PAINT_THEMES.forEach((themeName) => {
      _checkFrame({ input, frame: HOLD, themeName });
    });
  });
});

test("a chip and a link name each front mark all through the sweep", () => {
  const { withoutLabels: _withoutLabels, ...labeled } = GLOBE_INPUTS;
  Object.values(labeled).forEach((input) => {
    // Steps of three quarters meet every phase between two frames.
    Array.from({ length: 105 }, (_, index) => {
      return 30 + index * 0.75;
    }).forEach((frame) => {
      _checkFrame({ input: _withoutGrid(input), frame });
    });
  });
});

test("no front mark is ever without its chip between two frames", () => {
  const {
    withoutLabels: _withoutLabels,
    crowdedLimb: _crowdedLimb,
    ...labeled
  } = GLOBE_INPUTS;
  Object.entries(labeled).forEach(([name, input]) => {
    getQuarterFrames({ from: 30, to: 108 }).forEach((frame) => {
      const markup = draw({ frame, input: _withoutGrid(input) });
      assert.deepEqual(
        getDataValues(markup, "data-chip"),
        getMarksFromMarkup(markup).map(prop("id")),
        `${name} f${frame}`,
      );
    });
  });
});

test("a chip keeps its side of the mark while the globe turns", () => {
  ["default", "dateline", "fourAtOnePlace"].forEach((name) => {
    const input = GLOBE_INPUTS[name as keyof typeof GLOBE_INPUTS];
    const sides = new Map<string, Set<string>>();
    Array.from({ length: 121 }, (_, index) => {
      return 30 + index;
    }).forEach((frame) => {
      const markup = draw({ frame, input });
      const ink = getPaintedInkFromMarkup(markup);
      getMarksFromMarkup(markup).forEach(({ id, x, y }) => {
        const box = _getInkOf({ ink, name: "data-chip", id });
        assert.ok(box, `${name} f${frame}`);
        const center = _getCenter(box);
        const side = `${Math.round(center.x - x)} ${Math.round(center.y - y)}`;
        sides.set(id, (sides.get(id) ?? new Set()).add(side));
      });
    });
    sides.forEach((places, id) => {
      assert.equal(places.size, 1, `${name} ${id}: ${[...places].join(", ")}`);
    });
  });
});

test("cases at one place share the point and keep a chip and a row each", () => {
  const markup = draw({ frame: HOLD, input: GLOBE_INPUTS.fourAtOnePlace });
  const marks = getMarksFromMarkup(markup);
  assert.equal(new Set(marks.map(prop("x"))).size, 1);
  assert.equal(new Set(marks.map(prop("y"))).size, 1);
  assert.equal(getDataValues(markup, "data-chip").length, 4);
  assert.equal(getDataValues(markup, "data-incident-label").length, 4);
});

test("a graphic without labels has no rows, chips or links", () => {
  [30, 72, 114, HOLD].forEach((frame) => {
    const markup = draw({ frame, input: GLOBE_INPUTS.withoutLabels });
    ["data-chip", "data-leader", "data-incident-label"].forEach((name) => {
      assert.deepEqual(getDataValues(markup, name), [], `${name} f${frame}`);
    });
    assert.ok(!markup.includes("Off view"));
    assert.ok(getMarksFromMarkup(markup).length > 0);
  });
});

test("a case without room for a chip is accented with its row instead", () => {
  const input = GLOBE_INPUTS.crowdedLimb;
  const accented = new Set<string>();
  const chips = getDataValues(draw({ frame: HOLD, input }), "data-chip");
  const withoutChip = input.incidents.map(prop("id")).filter((id) => {
    return !chips.includes(id);
  });
  Array.from({ length: 40 }, (_, index) => {
    return 109 + index;
  }).forEach((frame) => {
    const ids = getDataValues(draw({ frame, input }), "data-accented");
    assert.ok(new Set(ids).size <= 1, `f${frame}: one at a time`);
    ids.forEach((id) => {
      accented.add(id);
    });
  });
  assert.ok(withoutChip.length > 0, "The input must crowd out a chip");
  withoutChip.forEach((id) => {
    assert.ok(accented.has(id), id);
    assert.ok(input.incidents.some(propEq("id", id)));
  });
});
