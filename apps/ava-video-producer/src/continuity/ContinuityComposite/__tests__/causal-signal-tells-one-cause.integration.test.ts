import assert from "node:assert/strict";
import test from "node:test";
import { makeMappingStageFromFrame } from "../../../../avandar-adapter/AttributeMappingScreen/makeMappingStageFromFrame/makeMappingStageFromFrame";
import {
  drawSignal,
  getDistance,
  getDistanceToLine,
  getLength,
  listLineBoxes,
  makeSignalStudy,
  MENU,
  OBSTACLES,
  PLACES,
  RULE,
  type SignalFrame,
} from "./causalSignal.fixtures";
import {
  getOverlap,
  getPointerSweep,
  isAround,
  listFilmFrames,
  type Rect,
} from "./focusHandoff.fixtures";
import { growRect } from "./stillDiagramCard.fixtures";

const TOTAL = "Illustrative total: 10 kits";
/** The least free space between the explanation and what it explains. */
const CLEARANCE = 20;

/** Fails if one part covers another, and says by how much. */
function _assertApart({
  part,
  other,
  name,
}: Readonly<{ part: Rect; other: Rect; name: string }>): void {
  const { x, y } = getOverlap(part, other);
  assert.ok(x <= 0 || y <= 0, `${name}: they share ${x} by ${y}`);
}

/** The cards of a frame: the rows, the sum and the tile. */
function _listCards({ rows, sum, tile }: Readonly<SignalFrame>): Rect[] {
  return [rows, sum, tile].flatMap((card) => {
    return card ? [card] : [];
  });
}

test("the keyed rows stand whole from f340 to f397, with nothing dimmed", () => {
  const frames = listFilmFrames({ from: 340, to: 397 });
  drawSignal({ handoff: makeSignalStudy(), frames }).forEach((shown) => {
    const name = `f${shown.frame}`;
    assert.equal(shown.rows?.opacity, 1, name);
    assert.equal(shown.drawn.spotlights.length, 0, name);
    assert.equal(shown.sum, undefined, name);
    ["Case 01", "Visit A", "Case 02", "No match", "Case 03", "Visit B"].forEach(
      (words) => {
        assert.ok(shown.rows?.words.includes(words), `${name}: ${words}`);
      },
    );
  });
});

test("the keyed rows leave the rule, its menu, the button and the pointer free", () => {
  const frames = listFilmFrames({ from: 330, to: 406.5, step: 0.5 });
  const obstacles = Object.entries({
    ...OBSTACLES,
    menu: MENU,
    pointer: getPointerSweep({ from: 330, to: 428 }),
  });
  const shown = drawSignal({ handoff: makeSignalStudy(), frames });
  shown.forEach(({ frame, rows }) => {
    assert.ok(rows, `the rows are there on f${frame}`);
    obstacles.forEach(([name, other]) => {
      _assertApart({ part: rows, other, name: `f${frame}, ${name}` });
    });
  });
});

test("nothing explains the choice before Sum stands in the control", () => {
  const frames = [...listFilmFrames({ from: 407, to: 429 }), 428.75, 429.75];
  drawSignal({ handoff: makeSignalStudy(), frames }).forEach((shown) => {
    const name = `f${shown.frame}`;
    assert.equal(shown.rows, undefined, name);
    assert.equal(shown.sum, undefined, name);
    assert.equal(shown.tile, undefined, name);
    assert.equal(shown.line, undefined, name);
    assert.equal(shown.drawn.spotlights.length, 0, name);
  });
  const [click, committed] = drawSignal({
    handoff: makeSignalStudy(),
    frames: [420, 428],
  }).map(({ drawn }) => {
    return makeMappingStageFromFrame(drawn.productFrame!);
  });
  assert.equal(click.valuePickerRuleType, "most_frequent");
  assert.equal(committed.valuePickerRuleType, "sum");
});

test("the control is marked and the empty panel ready by f443, with no line yet", () => {
  const [before, ready, late] = drawSignal({
    handoff: makeSignalStudy(),
    frames: [433.75, 443, 443.75],
  });
  assert.equal(before.sum, undefined);
  assert.equal(before.tile, undefined);
  [ready, late].forEach(({ sum, tile, port, line, drawn }) => {
    assert.equal(sum?.opacity, 1);
    assert.equal(tile?.opacity, 1);
    assert.deepEqual(port && { ...port, opacity: 1 }, {
      ...PLACES.port,
      opacity: 1,
    });
    assert.equal(line, undefined);
    assert.equal(drawn.spotlights[0]?.opacity, 1);
    assert.ok(isAround(drawn.spotlights[0], RULE));
  });
});

test("the panel and its tile hold no number until the signal has arrived", () => {
  const frames = listFilmFrames({ from: 434, to: 459.75, step: 0.25 });
  drawSignal({ handoff: makeSignalStudy(), frames }).forEach((shown) => {
    const name = `f${shown.frame}`;
    assert.deepEqual(shown.sum?.words, [], name);
    assert.equal(shown.tile?.text, "", name);
  });
});

test("the line grows from the control's edge to the port, only forward", () => {
  const frames = listFilmFrames({ from: 444, to: 460, step: 0.25 });
  const shown = drawSignal({ handoff: makeSignalStudy(), frames });
  const lines = shown.map(({ line, frame }) => {
    assert.ok(line, `the line is there on f${frame}`);
    assert.equal(line.opacity, 1, `f${frame}`);
    return line;
  });
  lines.forEach(({ points: [start] }) => {
    assert.ok(getDistance(start, RULE) <= 2, "it starts at the control");
    const inset = Math.min(
      Math.abs(start.x - RULE.x),
      Math.abs(start.x - RULE.x - RULE.width),
    );
    assert.ok(inset <= 2, "it starts at the control's edge");
  });
  const full = lines.at(-1)!.points;
  const covered = lines.map(({ tip, points }) => {
    assert.ok(getDistanceToLine(tip, full) <= 1, "the tip is on the line");
    return getLength(points);
  });
  covered.slice(1).forEach((length, index) => {
    assert.ok(length > covered[index], `it moves on at f${frames[index + 1]}`);
  });
  const { tip } = lines.at(-1)!;
  assert.ok(getDistance(tip, PLACES.port) <= 4, `${tip.x}, ${tip.y}`);
  const [before] = drawSignal({ handoff: makeSignalStudy(), frames: [459] });
  assert.ok(getDistance(before.line!.tip, PLACES.port) > 0);
});

test("the inputs answer the arrival on f460 and the total stands on f467", () => {
  const frames = [460, 466.75, ...listFilmFrames({ from: 467, to: 520 })];
  drawSignal({ handoff: makeSignalStudy(), frames }).forEach((shown) => {
    const name = `f${shown.frame}`;
    assert.equal(shown.sum?.opacity, 1, name);
    assert.deepEqual(
      shown.sum?.words.filter((words) => {
        return /^\d+$|Missing/.test(words);
      }),
      ["2", "4", "4", "Missing"],
      name,
    );
    assert.equal(shown.tile?.text, shown.frame < 467 ? "" : TOTAL, name);
    assert.equal(shown.tile?.opacity, 1, name);
    assert.equal(shown.line?.opacity, 1, name);
  });
});

test("the explanation keeps 20 units from the control and the button", () => {
  const frames = listFilmFrames({ from: 434, to: 528.5, step: 0.5 });
  const wide = {
    rule: growRect({ rect: RULE, by: CLEARANCE }),
    button: growRect({ rect: OBSTACLES.addField, by: CLEARANCE }),
  };
  const others = {
    ...OBSTACLES,
    pointer: getPointerSweep({ from: 434, to: 560 }),
  };
  drawSignal({ handoff: makeSignalStudy(), frames }).forEach((shown) => {
    const cards = _listCards(shown);
    assert.equal(cards.length, 2, `f${shown.frame}`);
    cards.forEach((part) => {
      Object.entries({ ...others, ...wide }).forEach(([name, other]) => {
        _assertApart({ part, other, name: `f${shown.frame}, ${name}` });
      });
    });
    _assertApart({ part: cards[0], other: cards[1], name: "card and tile" });
  });
});

test("the line runs round the menu, the button and the pointer", () => {
  const frames = listFilmFrames({ from: 444, to: 528, step: 0.5 });
  const { rule: _rule, ruleSelect, manualFields, ...others } = OBSTACLES;
  const obstacles = Object.entries({
    ...others,
    menu: MENU,
    manualFields,
    pointer: getPointerSweep({ from: 434, to: 560 }),
    selectText: { ...ruleSelect, x: RULE.x + 8, width: RULE.width - 16 },
    tile: PLACES.tile,
    card: PLACES.sum,
  });
  drawSignal({ handoff: makeSignalStudy(), frames }).forEach((shown) => {
    const boxes = listLineBoxes(shown.line!);
    obstacles.forEach(([name, other]) => {
      boxes.forEach((part) => {
        _assertApart({ part, other, name: `f${shown.frame}, ${name}` });
      });
    });
  });
});

test("everything is gone by f529 and the form stays free to the end", () => {
  const frames = [
    528,
    ...listFilmFrames({ from: 529, to: 560 }),
    ...listFilmFrames({ from: 565, to: 869, step: 8 }),
  ];
  const [last, ...after] = drawSignal({ handoff: makeSignalStudy(), frames });
  assert.ok(last.sum && last.sum.opacity > 0 && last.sum.opacity < 0.5);
  assert.equal(last.line?.opacity, last.sum.opacity);
  after.forEach((shown) => {
    const { pictures, spotlights, outlines, annotations } = shown.drawn;
    const parts = [pictures, spotlights, outlines, annotations];
    const count = parts.flat().length + (shown.line ? 1 : 0);
    assert.equal(count, 0, `f${shown.frame}`);
    assert.equal(shown.drawn.numCards, 0, `f${shown.frame}`);
  });
});
