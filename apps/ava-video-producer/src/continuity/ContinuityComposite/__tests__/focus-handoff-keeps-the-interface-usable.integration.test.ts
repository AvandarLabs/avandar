import assert from "node:assert/strict";
import { realpathSync } from "node:fs";
import test from "node:test";
import { makeMappingStageFromFrame } from "../../../../avandar-adapter/AttributeMappingScreen/makeMappingStageFromFrame/makeMappingStageFromFrame";
import study from "../../../../storyboards/explainers/study-focus-handoff.json";
import cursorTargets from "../../../avandar/cursor-targets.json";
import { measuredPath } from "../../../avandar/measuredPath";
import { StageTheme } from "../../../scenes/StageTheme/StageTheme";
import { OverlayMotion } from "../../OverlayMotion/OverlayMotion";
import {
  BEAT_START,
  CONTROLS,
  drawHandoff,
  getOverlap,
  type HandoffFrame,
  isAround,
  listCroppedTexts,
  listFilmFrames,
  makeHandoff,
  type Rect,
} from "./focusHandoff.fixtures";

/** Both controls of the group, with room for an outline between others. */
const GROUP = { x: 502, y: 233, width: 822, height: 107 };
/** The words of the marked choice, inside its button. */
const ONE_VALUE_WORDS = { x: 512, y: 243, width: 55, height: 13 };
const RULE = { x: 502, y: 294.875, width: 822, height: 36 };
/** Film frames before the product's own first frame. */
const PRODUCT_START = 210;
/** The pointer's drawn size at rest, from its hotspot. */
const POINTER = { x: -12, y: -12, width: 44, height: 48 };

/** Changes the study to one of its treatments of the field group. */
function _markGroup(effect: "focus" | "bracket") {
  return (content: {
    effect: string;
    source: Rect;
    diagrams: Array<{ source?: Rect | null }>;
    annotations: object[];
  }): void => {
    content.effect = effect;
    content.source = GROUP;
    content.diagrams[1].source = GROUP;
    content.annotations.push({
      at: 294,
      until: 374,
      kind: "bracket",
      target: GROUP,
      seed: 17,
    });
  };
}

/** The outline's two lines and its wobble, across. */
const OUTLINE_INK = 8;

/** The line of a circle and how far a hand wobbles off it, to each side. */
const CIRCLE_INK = 3;

/**
 * How far out the words' corners lie in the circle drawn around a target, as a
 * share of its radius, and where its line ends. The notation's circle passes
 * through the corners of its target.
 */
function _getCircleReach(target: Rect): {
  inner: number;
  outer: { right: number; bottom: number };
} {
  const radius = {
    x: target.width / Math.SQRT2,
    y: target.height / Math.SQRT2,
  };
  const center = {
    x: target.x + target.width / 2,
    y: target.y + target.height / 2,
  };
  const corners = [0, 1].flatMap((right) => {
    return [0, 1].map((below) => {
      const x = ONE_VALUE_WORDS.x + right * ONE_VALUE_WORDS.width;
      const y = ONE_VALUE_WORDS.y + below * ONE_VALUE_WORDS.height;
      return Math.hypot((x - center.x) / radius.x, (y - center.y) / radius.y);
    });
  });
  return {
    inner: Math.max(...corners),
    outer: {
      right: center.x + radius.x + CIRCLE_INK,
      bottom: center.y + radius.y + CIRCLE_INK,
    },
  };
}

function _countOnTop(drawn: HandoffFrame): number {
  return (
    drawn.pictures.length +
    drawn.spotlights.length +
    drawn.outlines.length +
    drawn.annotations.length +
    drawn.connectors
  );
}

/** What the drawn pictures say inside their crops. */
function _readWords(drawn: HandoffFrame): string[] {
  return drawn.pictures.flatMap(({ element }) => {
    return listCroppedTexts(element).map(({ words }) => {
      return words;
    });
  });
}

/** Where the pointer goes in the mapping feature, as product frames. */
function _listPointerKeys(): ReturnType<typeof measuredPath> {
  return measuredPath({ beats: cursorTargets["attribute-mapping"] });
}

/** The area the pointer sweeps between two film frames. */
function _getPointerSweep({
  from,
  to,
}: Readonly<{ from: number; to: number }>): Rect {
  const keys = _listPointerKeys();
  const last = keys.findIndex(({ at }) => {
    return at + PRODUCT_START >= to;
  });
  // It may still be on its way from the last target it left.
  const first = keys.filter(({ at }) => {
    return at + PRODUCT_START <= from;
  }).length;
  const reached = keys.slice(Math.max(0, first - 1), last + 1);
  const [left, right] = [Math.min, Math.max].map((pick) => {
    return pick(
      ...reached.map(({ x }) => {
        return x;
      }),
    );
  });
  const [top, bottom] = [Math.min, Math.max].map((pick) => {
    return pick(
      ...reached.map(({ y }) => {
        return y;
      }),
    );
  });
  return {
    x: left + POINTER.x,
    y: top + POINTER.y,
    width: right - left + POINTER.width,
    height: bottom - top + POINTER.height,
  };
}

test("nothing stands on the interface before the rows move, while the rule is chosen, or after the sum is explained", () => {
  const frames = [
    ...listFilmFrames({ from: 180, to: 309, step: 3 }),
    ...listFilmFrames({ from: 358, to: 443 }),
    443.75,
    ...listFilmFrames({ from: 524, to: 869, step: 5 }),
    869,
  ];
  drawHandoff({ handoff: makeHandoff(), frames }).forEach((drawn, index) => {
    assert.equal(_countOnTop(drawn), 0, `f${frames[index]}`);
  });
});

test("the finished keyed rows stand beside the rule from f332 to f350, with nothing marked", () => {
  const frames = listFilmFrames({ from: 332, to: 350 });
  drawHandoff({ handoff: makeHandoff(), frames }).forEach((drawn, index) => {
    const name = `f${frames[index]}`;
    assert.equal(drawn.pictures.length, 1, name);
    assert.equal(drawn.pictures[0].opacity, 1, name);
    assert.equal(drawn.spotlights.length, 0, name);
    ["Case 01", "Visit A", "Case 02", "No match", "Case 03", "Visit B"].forEach(
      (words) => {
        assert.ok(_readWords(drawn).includes(words), `${name}: ${words}`);
      },
    );
  });
});

test("the finished sum stands from f464 to f513 with its rule in focus", () => {
  const frames = listFilmFrames({ from: 464, to: 513 });
  drawHandoff({ handoff: makeHandoff(), frames }).forEach((drawn, index) => {
    const name = `f${frames[index]}`;
    assert.equal(drawn.pictures.length, 1, name);
    assert.equal(drawn.pictures[0].opacity, 1, name);
    ["2 + 4 + 4", "Total kits", "10", "kits"].forEach((words) => {
      assert.ok(_readWords(drawn).includes(words), `${name}: ${words}`);
    });
    assert.equal(drawn.spotlights.length, 1, name);
    assert.ok(isAround(drawn.spotlights[0], RULE), name);
    assert.ok(!isAround(drawn.spotlights[0], CONTROLS.oneValue), name);
  });
});

test("the rule is in focus ten frames before its picture arrives", () => {
  const [before, first, last, picture] = drawHandoff({
    handoff: makeHandoff(),
    frames: [443.75, 444, 453, 454],
  });
  assert.equal(before.spotlights.length, 0);
  assert.equal(first.spotlights.length, 1);
  assert.ok(first.spotlights[0].opacity < last.spotlights[0].opacity);
  assert.equal(last.pictures.length, 0);
  assert.equal(picture.pictures.length, 1);
  assert.equal(picture.spotlights[0].opacity, 1);
});

test("no picture touches a control, the badges, the caption or the pointer's path", () => {
  const frames = listFilmFrames({ from: 310, to: 523 });
  const obstacles = Object.entries({
    ...CONTROLS,
    firstPointerPath: _getPointerSweep({ from: 310, to: 357 }),
    secondPointerPath: _getPointerSweep({ from: 444, to: 560 }),
  });
  let numPictures = 0;
  drawHandoff({ handoff: makeHandoff(), frames }).forEach((drawn, index) => {
    drawn.pictures.forEach((picture) => {
      numPictures += 1;
      obstacles.forEach(([name, obstacle]) => {
        const { x, y } = getOverlap(picture, obstacle);
        assert.ok(
          x <= 0 || y <= 0,
          `f${frames[index]}: the picture covers ${name} by ${x} by ${y}`,
        );
      });
    });
  });
  assert.equal(numPictures, 36 + 70);
});

test("a picture stands in one place for as long as it is there", () => {
  [
    { from: 322, to: 357 },
    { from: 454, to: 523 },
  ].forEach((span) => {
    const places = drawHandoff({
      handoff: makeHandoff(),
      frames: listFilmFrames({ ...span, step: 0.5 }),
    }).map(({ pictures: [{ x, y, width, height, element }] }) => {
      const { transform } = (element as HTMLElement).style;
      return JSON.stringify({ x, y, width, height, transform });
    });
    assert.equal(new Set(places).size, 1);
  });
});

test("one circle is around One value only while annotations are on", () => {
  const frames = listFilmFrames({ from: 320, to: 340 });
  drawHandoff({ handoff: makeHandoff(), frames }).forEach((drawn, index) => {
    assert.equal(drawn.annotations.length, 1, `f${frames[index]}`);
    const { inner, outer } = _getCircleReach(drawn.annotations[0]);
    assert.ok(inner < 1, "the circle holds the whole choice");
    assert.ok(outer.right < CONTROLS.everyValue.x);
    assert.ok(outer.bottom < CONTROLS.rule.y);
  });
  const withoutMarks = makeHandoff({
    change: (_content, props) => {
      props.annotations = false;
    },
  });
  drawHandoff({ handoff: withoutMarks, frames }).forEach((drawn) => {
    assert.equal(drawn.annotations.length, 0);
    assert.equal(drawn.spotlights.length, 0);
  });
});

(["focus", "bracket"] as const).forEach((effect) => {
  test(`the ${effect} treatment holds both controls of the group in one mark`, () => {
    const frames = listFilmFrames({ from: 454, to: 513 });
    const handoff = makeHandoff({ change: _markGroup(effect) });
    drawHandoff({ handoff, frames }).forEach((drawn, index) => {
      const name = `f${frames[index]}`;
      const isBracket = effect === "bracket";
      const marks = isBracket ? drawn.outlines : drawn.spotlights;
      assert.equal(marks.length, 1, name);
      assert.equal(drawn.outlines.length + drawn.spotlights.length, 1, name);
      assert.ok(isAround(marks[0], CONTROLS.oneValue), name);
      assert.ok(isAround(marks[0], CONTROLS.rule), name);
      // The authored bracket repeats the outline, so only one is drawn.
      assert.equal(drawn.annotations.length, isBracket ? 0 : 1, name);
      assert.equal(drawn.connectors, 0, name);
    });
  });
});

test("the outline's line runs between the controls, through none of them", () => {
  const handoff = makeHandoff({ change: _markGroup("bracket") });
  const [{ outlines }] = drawHandoff({ handoff, frames: [480] });
  const [{ x, y, width, height }] = outlines;
  const reach = OUTLINE_INK / 2;
  const line = (rect: Rect) => {
    return {
      x: rect.x - reach,
      y: rect.y - reach,
      width: rect.width + 2 * reach,
      height: rect.height + 2 * reach,
    };
  };
  const sides = [
    { x, y, width, height: 0 },
    { x, y: y + height, width, height: 0 },
    { x, y, width: 0, height },
    { x: x + width, y, width: 0, height },
  ].map(line);
  sides.forEach((side) => {
    Object.entries(CONTROLS).forEach(([name, control]) => {
      const overlap = getOverlap(side, control);
      assert.ok(overlap.x <= 0 || overlap.y <= 0, name);
    });
  });
});

test("an authored bracket on another control stays beside the outline", () => {
  const handoff = makeHandoff({
    change: (content, props) => {
      _markGroup("bracket")(content);
      props.beats[1].content.annotations.at(-1).target = RULE;
    },
  });
  const [drawn] = drawHandoff({ handoff, frames: [480] });
  assert.equal(drawn.outlines.length, 1);
  assert.deepEqual(drawn.annotations, [RULE]);
});

test("a signal still draws its line, and only from its cue", () => {
  const handoff = makeHandoff({
    change: (content) => {
      content.effect = "signal";
      content.signalAt = 310;
    },
  });
  const [before, after] = drawHandoff({
    handoff,
    frames: [BEAT_START + 310, BEAT_START + 325],
  });
  assert.equal(before.connectors, 0);
  assert.equal(after.connectors, 1);
});

test("the circle is whole by f320, still whole on f340, and gone on f350", () => {
  const cue = study.shots[0].props.beats[1].content.annotations![0];
  const read = (frame: number) => {
    return OverlayMotion.getAnnotationProgress({
      frame: frame - BEAT_START,
      cue,
      timing: {
        duration: 18,
        easing: StageTheme.getClassicStageMotion().reveal.easing,
      },
    });
  };
  assert.equal(read(310), 0);
  assert.ok(read(320) > 0.95);
  assert.equal(read(340), 1);
  assert.equal(read(350), 0);
});

test("the interface's own actions stay on their frames", () => {
  const frames = [359, 360, 367, 368, 420, 427, 428, 540, 547, 548];
  const stages = drawHandoff({ handoff: makeHandoff(), frames }).map(
    ({ productFrame }) => {
      return makeMappingStageFromFrame(productFrame!);
    },
  );
  const read = (frame: number) => {
    return stages[frames.indexOf(frame)];
  };
  assert.equal(read(367).isRuleMenuOpen, false);
  assert.equal(read(368).isRuleMenuOpen, true);
  assert.equal(read(427).valuePickerRuleType, "most_frequent");
  assert.equal(read(428).valuePickerRuleType, "sum");
  assert.equal(read(547).manualField, undefined);
  assert.ok(read(548).manualField);
  const clicks = _listPointerKeys().map(({ at }) => {
    return at + PRODUCT_START;
  });
  [360, 420, 540].forEach((click) => {
    assert.ok(clicks.includes(click + 8), `holds the click on f${click}`);
  });
});

test("both addresses of the study open one storyboard", () => {
  const [current, alias] = ["focus-handoff", "field-grouping"].map((name) => {
    return realpathSync(
      new URL(
        `../../../../storyboards/explainers/study-${name}.json`,
        import.meta.url,
      ),
    );
  });
  assert.equal(alias, current);
});
