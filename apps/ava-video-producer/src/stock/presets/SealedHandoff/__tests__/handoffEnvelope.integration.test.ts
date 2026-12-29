/** The envelope folds shut, travels shut, lands, and only then may open. */
import assert from "node:assert/strict";
import {
  getUnion,
  isInside,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getInk,
  getNames,
  getTheme,
  getTrayGap,
  INPUTS,
  readFrame,
  testUnderEveryTheme,
  type HandoffFrame,
  type InputName,
} from "./handoffStage";

/** The widest any outline of the envelope gets. */
const MAX_LINE_WIDTH = 3;
/** How far a line drawn by hand may be off. */
const MAX_STRAY = 1.6;

type Case = { name: InputName; themeName: string };

function _isOnTray(data: Readonly<Record<string, string>>): boolean {
  return "data-recipient-tray" in data || "data-landing-mark" in data;
}

function _getHull({ offset: { x, y } }: Readonly<HandoffFrame>): Box {
  return { left: x, top: y, right: x + 536, bottom: y + 266 };
}

/** The frames one input is closed on, a few of them under extreme themes. */
function _getClosedFrames(name: InputName): number[] {
  return INPUTS[name].revealRule === "recipient"
    ? [70, 76, 82, 95.25, 109, 124]
    : [70, 82, 95.25, 109, 124, 141, 167];
}

function _assertStaysClosed({ name, themeName }: Readonly<Case>): void {
  const input = INPUTS[name];
  const brief = input.brief.map(({ id }, index) => {
    return { id, line: `Other words ${index}` };
  });
  const isRough = getTheme(themeName).semantic.sketch.shape.roughness > 0;
  const reach = MAX_LINE_WIDTH / 2 + (isRough ? MAX_STRAY : 0) + 1e-6;
  _getClosedFrames(name).forEach((at) => {
    const label = `${name} f${at}`;
    const frame = readFrame({ frame: at, input, themeName });
    assert.ok(frame.isBriefHidden, `${label}: the brief is not covered`);
    assert.ok(frame.markup.includes("data-brief-paper"), label);
    assert.ok(frame.tips.lower <= 134 && frame.tips.side >= 268, label);
    assert.ok(frame.tips.top >= 134, `${label}: top flap`);
    const other = readFrame({
      frame: at,
      input: { ...input, brief },
      themeName,
    });
    assert.equal(frame.visibleMarkup, other.visibleMarkup, label);
    const hull = _getHull(frame);
    const closed: Box = {
      left: hull.left - reach,
      top: hull.top - reach,
      right: hull.right + reach,
      bottom: hull.bottom + reach,
    };
    getInk(frame)
      .filter(({ data }) => {
        return !_isOnTray(data);
      })
      .forEach((ink) => {
        assert.ok(
          isInside(ink, closed),
          `${label}: ${JSON.stringify({ ink, closed })}`,
        );
      });
  });
}

testUnderEveryTheme(
  "a closed envelope shows nothing of its brief or outside its hull",
  (themeName) => {
    getNames(themeName).forEach((name) => {
      _assertStaysClosed({ name, themeName });
    });
  },
);

/** The outline of every flap that is folded over the brief. */
function _getCoveringPaths({ tips }: Readonly<HandoffFrame>): string[] {
  const { lower, side, top } = tips;
  return [
    ...(lower < 266 ? [`M0 266 L268 ${lower} L536 266 z`] : []),
    ...(side > 0
      ? [`M0 0 L${side} 133 L0 266 z M536 0 L${536 - side} 133 L536 266 z`]
      : []),
    ...(top > 0 ? [`M0 0 L268 ${top} L536 0 z`] : []),
  ];
}

/** What is cut out of the brief, by the flaps it is cut along. */
function _getCutPaths({ markup }: Readonly<HandoffFrame>): string[] {
  const start = markup.indexOf("<g data-brief-content=");
  const around = markup.slice(markup.indexOf("data-envelope-body="), start);
  return [
    ...around.matchAll(
      /<g clip-path="url\(#([^)]*)\)"><clipPath id="\1"><path d="M-1000 -1000 H2000 V2000 H-1000 z ([^"]*)" clip-rule="evenodd">/g,
    ),
  ].map(([, , path]) => {
    return path;
  });
}

function _assertPaperIsIn({
  frame,
  label,
}: Readonly<{ frame: HandoffFrame; label: string }>): void {
  const paper = getUnion(
    getInk(frame).filter(({ data }) => {
      return "data-brief-paper" in data;
    }),
  );
  assert.ok(paper && isInside(paper, _getHull(frame)), `${label}: paper`);
}

/** Shows the brief only where no flap is, on the way in and on the way out. */
function _assertShowsBriefInOpening({ name, themeName }: Case): void {
  const input = INPUTS[name];
  const isFull = name === "default" && themeName === "classic";
  const opening =
    input.revealRule === "recipient"
      ? getQuarterFrames({ from: 125, to: 141 })
      : [];
  const frames = [...getQuarterFrames({ from: 36, to: 69 }), ...opening].filter(
    (_, index) => {
      return isFull || index % 10 === 0;
    },
  );
  const numCuts = frames.map((at) => {
    const label = `${name} f${at}`;
    const frame = readFrame({ frame: at, input, themeName });
    if (frame.isBriefHidden) {
      assert.deepEqual(frame.tips, { lower: 134, side: 268, top: 134 }, label);
      return 3;
    }
    const covering = _getCoveringPaths(frame);
    assert.deepEqual(_getCutPaths(frame).sort(), covering.sort(), label);
    if (covering.length > 0) {
      _assertPaperIsIn({ frame, label });
    }
    return covering.length;
  });
  assert.ok(new Set(numCuts).size > 2, `${name}: ${numCuts}`);
}

testUnderEveryTheme(
  "the brief shows only in the opening the flaps leave",
  (themeName) => {
    getNames(themeName).forEach((name) => {
      _assertShowsBriefInOpening({ name, themeName });
    });
  },
);

/** One flap after the other, each of them only ever further on. */
function _assertFoldsInOrder({ name, themeName }: Case): void {
  const input = INPUTS[name];
  const read = (frame: number) => {
    return readFrame({ frame, input, themeName });
  };
  const lastOpen = read(69);
  assert.ok(!lastOpen.isBriefHidden, `${name}: closed before f70`);
  assert.ok(lastOpen.tips.top < 133, `${name}: ${lastOpen.tips.top} at f69`);
  assert.equal(read(70).tips.top, 134, `${name}: not closed at f70`);
  const atRest = read(12);
  assert.deepEqual(atRest.tips, { lower: 350, side: -36, top: -84 });
  assert.equal(read(36).markup, atRest.markup, `${name}: moves before f37`);
  assert.notEqual(read(37).markup, atRest.markup, `${name}: still at f37`);
  const way = getQuarterFrames({ from: 36, to: 70 })
    .filter((_, index) => {
      return index % 8 === 0;
    })
    .map(read);
  way.slice(1).forEach(({ tips }, index) => {
    const before = way[index].tips;
    assert.ok(tips.lower <= before.lower, `${name}: lower`);
    assert.ok(tips.side >= before.side, `${name}: sides`);
    assert.ok(tips.top >= before.top, `${name}: top`);
  });
}

testUnderEveryTheme(
  "the flaps fold in one after another from f37 to f70",
  (themeName) => {
    getNames(themeName)
      .slice(0, 3)
      .forEach((name) => {
        _assertFoldsInOrder({ name, themeName });
      });
  },
);

function _getTray({ visibleMarkup }: Readonly<HandoffFrame>): string {
  const start = visibleMarkup.search(/<(?:g|path)[^>]*data-recipient-tray/);
  return visibleMarkup.slice(
    start,
    visibleMarkup.indexOf("<g data-envelope-body="),
  );
}

/** How far the hull's lower edge is from the tray's upper one. */
function _getGap(frame: Readonly<HandoffFrame>): number {
  const tray = frame.markup.match(/d="M322 (\d+) h572/);
  assert.ok(tray, "no tray");
  return Math.abs(Number(tray[1]) - _getHull(frame).bottom);
}

function _assertTravels({ name, themeName }: Case): void {
  const input = INPUTS[name];
  const read = (frame: number) => {
    return readFrame({ frame, input, themeName });
  };
  const start = read(12);
  const end = read(150);
  assert.deepEqual(read(81).offset, start.offset, `${name}: early`);
  assert.deepEqual(read(109).offset, end.offset, `${name}: late`);
  assert.ok(_getGap(end) <= 1, `${name}: ${_getGap(end)} from the tray`);
  assert.deepEqual(end.offset.x - start.offset.x, 272);
  // Every frame of the way, up to one that is still clear of the tray.
  const way = Array.from({ length: 28 }, (_, index) => {
    return read(81 + index);
  });
  const left = _getGap(way.at(-1)!);
  assert.ok(left > 1, `${name}: ${left} from the tray at f108`);
  assert.ok(_getGap(read(109)) <= 1, `${name}: not on the tray at f109`);
  // Outlines count as well, however wide they are and also by hand.
  way.slice(1).forEach((frame, index) => {
    const gap = getTrayGap(frame);
    assert.ok(gap > 1, `${name} f${82 + index}: ${gap} between the outlines`);
  });
  const contact = getTrayGap(read(109));
  assert.ok(contact <= 0, `${name} f109: ${contact} between the outlines`);
  way.slice(1).forEach(({ offset }, index) => {
    assert.ok(offset.x > way[index].offset.x + 1, `${name}: stands still`);
    assert.ok(offset.y < end.offset.y, `${name}: drags along the tray`);
  });
  [...way, read(125)].forEach((frame) => {
    assert.equal(_getTray(frame), _getTray(start), `${name}: tray moves`);
  });
}

testUnderEveryTheme(
  "the envelope travels from f82 to a tray that stays, and lands on f109",
  (themeName) => {
    getNames(themeName)
      .slice(0, 3)
      .forEach((name) => {
        _assertTravels({ name, themeName });
      });
  },
);

testUnderEveryTheme("the tray shows where to land from f12", (themeName) => {
  const frame = readFrame({ frame: 12, input: INPUTS.default, themeName });
  const mark = getInk(frame).filter(({ data, opacity }) => {
    return "data-landing-mark" in data && opacity > 0.2;
  });
  const box = getUnion(mark);
  assert.ok(box, "no mark");
  const landed = _getHull(
    readFrame({ frame: 109, input: INPUTS.default, themeName }),
  );
  const slack = MAX_LINE_WIDTH + MAX_STRAY;
  ["left", "right", "bottom"].forEach((side) => {
    const off = box[side as keyof Box] - landed[side as keyof Box];
    assert.ok(Math.abs(off) <= slack, `${side} is ${off} off`);
  });
});
