import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { TextLayout } from "../../../scenes/layout/TextLayout";
import { CONTINUITY_STAGE } from "../../continuityStage";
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
  type ShownLine,
  type SignalFrame,
} from "./causalSignal.fixtures";
import {
  getOverlap,
  getPointerSweep,
  type Handoff,
  isAround,
  listFilmFrames,
  type Rect,
} from "./focusHandoff.fixtures";
import {
  assertLabeledCard,
  assertWholeWords,
  getCardContrast,
  growRect,
  KEYS_OVERFLOW,
  readCardText,
} from "./stillDiagramCard.fixtures";
import {
  STILL_DIAGRAM_THEMES,
  type StillDiagramTheme,
} from "./stillDiagramThemes.fixtures";

/** A long unit, so that the tile's line is as wide as a real one gets. */
const LONG_UNIT = "water purification kit";
/** How far a hand-drawn outline may stray from its card. */
const STRAY = 1.5;
/** The least free space between a card and the marked control or button. */
const CLEARANCE = 20;

/** One film frame before each cue, on it, and once everything stands. */
const FRAMES = [
  329.75, 330, 339, 397, 397.25, 406, 407, 433.75, 434, 443, 443.75, 459.75,
  460, 466.75, 467, 500, 520, 520.25, 528, 528.75, 529,
];
const WAY = listFilmFrames({ from: 444, to: 460, step: 0.25 });

/** The theme table with the curves and dashes only the line reads. */
const THEMES: ReadonlyArray<Readonly<StillDiagramTheme>> = [
  ...STILL_DIAGRAM_THEMES,
  ...Object.entries({
    "anticipating-line": { easing: [0.25, -1, 0.75, 2] },
    "reversing-line": { easing: [0.25, 2, 0.75, -1] },
    "overshooting-line": { easing: [0.34, 1.56, 0.64, 1] },
    "sharp-corners": { bend: 0 },
    "wide-corners": { bend: 120 },
    "heavy-line": { strokeWidth: 40 },
    "solid-line": { dash: [] },
  }).map(([name, defaultProps]) => {
    return {
      name,
      themeId: "classic",
      patches: [{ components: { Connector: { defaultProps } } }],
    };
  }),
];

function _makeReader(
  handoff: Readonly<Handoff>,
): (frame: number) => SignalFrame {
  const frames = [...FRAMES, ...WAY];
  const drawn = drawSignal({ handoff, frames });
  return (frame) => {
    return drawn[frames.indexOf(frame)];
  };
}

function _assertApart({
  part,
  other,
  name,
}: Readonly<{ part: Rect; other: Rect; name: string }>): void {
  const { x, y } = getOverlap(part, other);
  assert.ok(x <= 0 || y <= 0, `${name}: they share ${x} by ${y}`);
}

/** Checks that every part is absent before its cue and there on it. */
function _assertCues(read: (frame: number) => SignalFrame): void {
  const show = ({
    frame,
    part,
  }: Readonly<{ frame: number; part: "rows" | "sum" | "tile" | "line" }>) => {
    return read(frame)[part]?.opacity ?? 0;
  };
  [329.75, 407].forEach((frame) => {
    assert.equal(show({ frame, part: "rows" }), 0, `rows on f${frame}`);
  });
  [330, 406].forEach((frame) => {
    assert.ok(show({ frame, part: "rows" }) > 0, `rows on f${frame}`);
  });
  [339, 397].forEach((frame) => {
    assert.equal(show({ frame, part: "rows" }), 1, `rows on f${frame}`);
  });
  assert.ok(show({ frame: 397.25, part: "rows" }) < 1);
  (["sum", "tile"] as const).forEach((part) => {
    [433.75, 529].forEach((frame) => {
      assert.equal(show({ frame, part }), 0, `${part} on f${frame}`);
    });
    [434, 528.75].forEach((frame) => {
      assert.ok(show({ frame, part }) > 0, `${part} on f${frame}`);
    });
    [443, 460, 520].forEach((frame) => {
      assert.equal(show({ frame, part }), 1, `${part} on f${frame}`);
    });
    assert.ok(show({ frame: 520.25, part }) < 1);
  });
  [443.75, 529].forEach((frame) => {
    assert.equal(show({ frame, part: "line" }), 0, `line on f${frame}`);
  });
  [444, 460, 520].forEach((frame) => {
    assert.equal(show({ frame, part: "line" }), 1, `line on f${frame}`);
  });
  [443, 459.75].forEach((frame) => {
    assert.deepEqual(read(frame).sum?.words, [], `words on f${frame}`);
  });
  assert.ok(read(460).sum?.words.includes("Missing"));
  [443, 460, 466.75].forEach((frame) => {
    assert.equal(read(frame).tile?.text, "", `tile on f${frame}`);
  });
  assert.equal(read(467).tile?.text, `Illustrative total: 10 ${LONG_UNIT}`);
}

/** Checks the way of the line on its quarter frames. */
function _assertWay(read: (frame: number) => SignalFrame): void {
  const lines = WAY.map((frame) => {
    return read(frame).line!;
  });
  const full = lines.at(-1)!.points;
  assert.ok(getDistance(lines.at(-1)!.tip, PLACES.port) <= 4);
  const lengths = lines.map(({ tip, points }, index) => {
    const stray = getDistanceToLine(tip, full);
    assert.ok(stray <= 1, `the tip is ${stray} off on f${WAY[index]}`);
    return getLength(points);
  });
  const steps = lengths.slice(1).map((length, index) => {
    return length - lengths[index];
  });
  assert.ok(Math.min(...steps) > -0.5, `${Math.min(...steps)} back`);
  // Whole film frames, as the film shows them.
  const [before, last] = [8, 4].map((quarters) => {
    const end = lengths.length - quarters;
    return lengths[end + 3] - lengths[end - 1];
  });
  assert.ok(last <= 1.5 * before + 1, `it jumps ${last} after ${before}`);
}

/** Checks that the painted line crosses nothing on its way to the port. */
function _assertFreeWay(line: Readonly<ShownLine>): void {
  const { rule: _rule, ruleSelect, manualFields, ...others } = OBSTACLES;
  const obstacles = Object.entries({
    ...others,
    menu: MENU,
    pointer: getPointerSweep({ from: 434, to: 560 }),
    selectText: { ...ruleSelect, x: ruleSelect.x + 12 },
    fieldset: growRect({ rect: manualFields, by: -12 }),
    cardWords: growRect({ rect: PLACES.sum, by: -4 }),
    tile: PLACES.tile,
  });
  const stage = { x: 0, y: 0, ...CONTINUITY_STAGE };
  listLineBoxes(line).forEach((part) => {
    assert.ok(isAround(stage, part), "the line is on the stage");
    obstacles.forEach(([name, other]) => {
      _assertApart({ part, other, name: `the line and ${name}` });
    });
  });
}

/** Checks the tile: one line of words, inside its edge, on a solid card. */
function _assertTile({
  handoff,
  tile,
  empty,
}: Readonly<{ handoff: Handoff; tile: Element; empty: Element }>): void {
  const words = tile.querySelector<HTMLElement>("[data-result-tile]")!;
  const { lines, fontSize, lineHeight } = readCardText(words);
  const role = handoff.theme.semantic.text.stage.floatingLabel;
  const edges = [tile, empty].map((card) => {
    const { style } = card.querySelector<HTMLElement>(".stillDiagramOutline")!;
    return Number.parseFloat(style.borderWidth || "0");
  });
  const room = {
    width: PLACES.tile.width - 2 * edges[0],
    height: PLACES.tile.height - 2 * edges[0],
  };
  lines.forEach((text) => {
    const run = TextLayout.measureTextRun({ text, fontSize, role });
    const width =
      run?.bounds.width ??
      (TextLayout.textUnits(text) +
        Math.max(0, role.letterSpacing ?? 0) * text.length) *
        fontSize;
    assert.ok(width <= room.width, `${text} is ${width} wide`);
  });
  assert.ok(lines.length * fontSize * lineHeight <= room.height);
  if (handoff.source.scope?.patches?.length === 0) {
    assert.equal(lines.length, 1, "a built-in theme keeps it on one line");
  }
  assert.ok(fontSize >= 12, `${fontSize} px`);
  const contrast = getCardContrast({ card: tile, color: words.style.color });
  assert.ok(contrast >= 4.5, `the total's contrast is ${contrast}`);
  assert.ok(edges[0] >= edges[1], "the filled tile is the stronger one");
}

/** What a card paints but its shadow: half an outline and its wobble. */
function _getPaintedCard({
  card,
  theme: { semantic },
}: Readonly<{ card: Rect; theme: Handoff["theme"] }>): Rect {
  const { sketch, stroke } = semantic;
  const line = Math.max(6, stroke.default * stroke.scale) / 2;
  return sketch.box.roughness > 0
    ? growRect({ rect: card, by: STRAY + line })
    : card;
}

/** Checks that every card stands in its place, clear of the interface. */
function _assertPlaces({
  handoff: { theme },
  early,
  late,
}: Readonly<{
  handoff: Handoff;
  early: SignalFrame;
  late: SignalFrame;
}>): void {
  const cards = { rows: early.rows!, sum: late.sum!, tile: late.tile! };
  const near = [OBSTACLES.rule, OBSTACLES.addField].map((rect) => {
    return growRect({ rect, by: CLEARANCE });
  });
  const obstacles = [...Object.values(OBSTACLES), ...near];
  Object.entries(cards).forEach(([part, { x, y, width, height }]) => {
    const card = { x, y, width, height };
    assert.deepEqual(card, PLACES[part as keyof typeof cards]);
    const painted = _getPaintedCard({ card, theme });
    obstacles.forEach((other) => {
      const name = `${part} on ${JSON.stringify(other)}`;
      _assertApart({ part: painted, other, name });
    });
  });
  const rows = _getPaintedCard({ card: PLACES.rows, theme });
  const other = growRect({ rect: MENU, by: 4 });
  _assertApart({ part: rows, other, name: "rows on the menu" });
}

/** Checks that nothing is painted at no place, or in a see-through line. */
function _assertPaint({ drawn, line }: Readonly<SignalFrame>): void {
  drawn.pictures.forEach(({ element }) => {
    assert.doesNotMatch(element.outerHTML, /NaN|Infinity/);
  });
  const svg = drawn.root.querySelector(".signalLine");
  assert.equal(svg === null, line === undefined);
  assert.doesNotMatch(svg?.outerHTML ?? "", /NaN|Infinity/);
  const port = drawn.root.querySelector("[data-signal-port]");
  [svg, port].forEach((part) => {
    Array.from(part?.querySelectorAll("path, circle") ?? []).forEach((mark) => {
      ["stroke", "fill"].forEach((name) => {
        const ink = mark.getAttribute(name) ?? "none";
        assert.match(ink, /^(#[0-9a-f]{6}|none)$/, "the ink is solid");
      });
    });
  });
}

THEMES.forEach(({ name, ...theme }) => {
  test(`the signal keeps its frames, places and words under ${name}`, () => {
    const handoff = makeSignalStudy({
      ...theme,
      change: ({ diagrams: [, sum] }) => {
        sum.request.input.labels.unit = LONG_UNIT;
      },
    });
    const read = _makeReader(handoff);
    _assertCues(read);
    _assertWay(read);
    const [early, late] = [read(339), read(500)];
    [early, late].forEach(_assertPaint);
    _assertFreeWay(late.line!);
    _assertPlaces({ handoff, early, late });
    [early.rows!, late.sum!].forEach(({ element }) => {
      assertLabeledCard(element);
    });
    assertWholeWords(late.sum!.element);
    if (!KEYS_OVERFLOW.includes(name)) {
      assertWholeWords(early.rows!.element);
    }
    const [tile, empty] = [read(467).tile!, read(443).tile!];
    _assertTile({ handoff, tile: tile.element, empty: empty.element });
  });
});

/** The study's line once it has arrived. */
function _getArrivedLine(theme: Omit<StillDiagramTheme, "name">): ShownLine {
  const [{ line }] = drawSignal({
    handoff: makeSignalStudy(theme),
    frames: [460],
  });
  return line!;
}

["rough-lines", "wildest-lines"].forEach((rough) => {
  test(`a line drawn by hand keeps to its way under ${rough}`, () => {
    const theme = THEMES.find(propEq("name", rough))!;
    const smooth = _getArrivedLine({ themeId: "classic", patches: [] });
    const drawn = _getArrivedLine(theme);
    const strays = drawn.points.map((point) => {
      return getDistanceToLine(point, smooth.points);
    });
    assert.ok(Math.max(...strays) > 0.1, "it is drawn by hand");
    // A point may stray across and down at once.
    const most = Math.SQRT2 * STRAY;
    assert.ok(Math.max(...strays) <= most, `${Math.max(...strays)} off`);
  });
});
