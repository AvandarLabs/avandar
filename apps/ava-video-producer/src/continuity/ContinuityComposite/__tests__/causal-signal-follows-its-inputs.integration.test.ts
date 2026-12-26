import assert from "node:assert/strict";
import test from "node:test";
import { toRgba } from "@mantine/core";
import { LUMA_JUMP } from "../../../../scripts/lib/FrameGateMeasurements/FrameGateMeasurements.constants";
import {
  drawSignal,
  getDistance,
  getDistanceToLine,
  listLineBoxes,
  makeSignalStudy,
  PLACES,
  RULE,
  type SignalFrame,
} from "./causalSignal.fixtures";
import {
  getOverlap,
  isAround,
  listFilmFrames,
  type Rect,
} from "./focusHandoff.fixtures";

type Change = NonNullable<Parameters<typeof makeSignalStudy>[0]>["change"];

/** The study's beats, on both sides of every cue. */
const FRAMES = [
  433, 434, 443, 443.75, 444, 452, 459.75, 460, 466.75, 467, 500, 520, 528, 529,
];

function _draw(change?: Change): SignalFrame[] {
  return drawSignal({ handoff: makeSignalStudy({ change }), frames: FRAMES });
}

/** What a frame shows, without ids that number the tree. */
function _readParts({
  line,
  port,
  tile,
  sum,
  drawn,
}: Readonly<SignalFrame>): object {
  return {
    line,
    port,
    spotlights: drawn.spotlights,
    pointer: drawn.productFrame,
    tile: tile && { ...tile, element: undefined },
    sum: sum && {
      ...sum,
      element: sum.element.innerHTML.replace(/still-[\w-]+/g, "id"),
    },
  };
}

function _setValues(values: ReadonlyArray<number | null>): Change {
  return ({ diagrams: [, sum] }) => {
    sum.request.input.observations = values.map((value, index) => {
      return { id: "abcdef"[index], value };
    });
  };
}

test("other inputs give another total, with the missing one still apart", () => {
  const shown = _draw(_setValues([1, 6, null, 2]));
  const [arrival, before, filled] = [460, 466.75, 467].map((frame) => {
    return shown[FRAMES.indexOf(frame)];
  });
  assert.deepEqual(
    arrival.sum?.words.filter((words) => {
      return /^\d+$|Missing/.test(words);
    }),
    ["1", "6", "Missing", "2"],
  );
  assert.equal(before.tile?.text, "");
  assert.equal(filled.tile?.text, "Illustrative total: 9 kits");
});

test("a picture of missing values alone cannot be authored", () => {
  assert.throws(() => {
    return makeSignalStudy({ change: _setValues([null, null]) });
  }, /At least one observation must be numeric/);
});

[
  { side: "left", x: 260, port: PLACES.port },
  {
    side: "right",
    x: 340,
    port: { ...PLACES.port, x: PLACES.sum.x + PLACES.sum.width - 12 },
  },
].forEach(({ side, x, port }) => {
  test(`the line and the port follow a moved control and a ${side} port`, () => {
    const control: Rect = { x, y: 150, width: 420, height: 40 };
    const shown = _draw((content) => {
      const [, sum] = content.diagrams;
      Object.assign(sum, { source: control });
      Object.assign(sum.connector, { to: port });
      // The tile leaves room for a line on the right.
      Object.assign(sum.result.tile, { x: 1260, width: 310 });
    });
    const at = (frame: number) => {
      return shown[FRAMES.indexOf(frame)];
    };
    assert.ok(isAround(at(444).drawn.spotlights[0], control));
    assert.deepEqual(at(443).port && { ...at(443).port, opacity: 1 }, {
      ...port,
      opacity: 1,
    });
    const { points, tip } = at(460).line!;
    const edge = side === "left" ? x : x + control.width;
    assert.ok(Math.abs(points[0].x - edge) <= 2, "it leaves the near edge");
    assert.ok(getDistance(points[0], control) <= 2);
    assert.ok(getDistance(tip, port) <= 4);
    assert.ok(getDistanceToLine(at(452).line!.tip, points) <= 1);
    listLineBoxes(at(460).line!).forEach((part) => {
      [PLACES.sum, { x: 1260, y: 624, width: 310, height: 96 }].forEach(
        (card) => {
          const overlap = getOverlap(part, card);
          assert.ok(overlap.x <= 0 || overlap.y <= 0, JSON.stringify(part));
        },
      );
    });
  });
});

test("without annotations the bracket goes and the signal stays", () => {
  const shown = _draw((_content, props) => {
    props.annotations = false;
  });
  const drawn = _draw();
  shown.forEach((frame, index) => {
    assert.equal(frame.drawn.annotations.length, 0);
    assert.deepEqual(_readParts(frame), _readParts(drawn[index]));
  });
  assert.equal(drawn[FRAMES.indexOf(467)].drawn.annotations.length, 1);
});

(["focus", "bracket"] as const).forEach((effect) => {
  test(`the ${effect} treatment sends no signal and keeps picture and tile`, () => {
    const shown = _draw((content) => {
      content.effect = effect;
    });
    shown.forEach(({ line, port, drawn }) => {
      assert.equal(line, undefined);
      assert.equal(port, undefined);
      assert.equal(drawn.connectors, 0);
    });
    const at = shown[FRAMES.indexOf(467)];
    assert.equal(at.tile?.text, "Illustrative total: 10 kits");
    assert.ok(at.sum?.words.includes("Missing"));
    const marks = [at.drawn.spotlights, at.drawn.outlines].flat();
    assert.equal(marks.length, 1);
    assert.ok(isAround(marks[0], RULE));
  });
});

test("a still picture without the signal's options comes whole, with a line that fades in", () => {
  const shown = _draw((content) => {
    const [, sum] = content.diagrams;
    ["connector", "payloadAt", "result"].forEach((name) => {
      delete sum[name];
    });
  });
  const at = (frame: number) => {
    return shown[FRAMES.indexOf(frame)];
  };
  assert.ok(at(434).sum?.words.includes("Missing"));
  shown.forEach(({ port, tile }) => {
    assert.equal(port, undefined);
    assert.equal(tile, undefined);
  });
  assert.equal(at(443.75).line, undefined);
  const [first, last] = [at(452).line!, at(500).line!];
  assert.deepEqual(first.points, last.points);
  assert.ok(first.opacity < last.opacity);
  assert.equal(last.opacity, 1);
  assert.deepEqual(last.head, []);
});

test("a picture that waits for no signal can still wait for its cue", () => {
  const shown = _draw((content) => {
    delete content.diagrams[1].connector;
    content.effect = "focus";
  });
  assert.deepEqual(shown[FRAMES.indexOf(459.75)].sum?.words, []);
  assert.ok(shown[FRAMES.indexOf(460)].sum?.words.includes("Missing"));
});

[
  { name: "tempo 0.8", motion: { tempo: 0.8 } },
  { name: "tempo 1.5", motion: { tempo: 1.5 } },
].forEach(({ name, motion }) => {
  test(`the authored cues do not move at ${name}`, () => {
    const handoff = makeSignalStudy({
      patches: [{ other: { video: { semantic: { motion } } } }],
    });
    const shown = drawSignal({ handoff, frames: FRAMES });
    _draw().forEach((usual, index) => {
      const { drawn, tile, line, sum } = shown[index];
      const frame = FRAMES[index];
      assert.equal(drawn.productFrame, usual.drawn.productFrame, `f${frame}`);
      assert.equal(tile?.text, usual.tile?.text, `f${frame}`);
      assert.deepEqual(sum?.words, usual.sum?.words, `f${frame}`);
      assert.equal(line === undefined, usual.line === undefined, `f${frame}`);
      if (frame <= 444 || frame >= 460) {
        assert.deepEqual(line?.tip, usual.line?.tip, `f${frame}`);
      }
    });
  });
});

["cameraMotion", "motionBlur"].forEach((name) => {
  test(`nothing of the explanation changes without ${name}`, () => {
    const [on, off] = [true, false].map((isOn) => {
      return _draw((_content, props) => {
        props[name] = isOn;
      }).map(_readParts);
    });
    assert.deepEqual(off, on);
  });
});

/** The share of a whole white frame that may turn black at once. */
const LARGEST_STEP = LUMA_JUMP / 255;

["classic", "avandar", "figtree-studio", "inter-studio"].forEach((themeId) => {
  test(`no fade of the study darkens or lights the film at once in ${themeId}`, () => {
    const handoff = makeSignalStudy({ themeId });
    const { a: strength } = toRgba(handoff.theme.semantic.color.scrim);
    [
      { from: 328, to: 341 },
      { from: 396, to: 408 },
      { from: 428, to: 445 },
      { from: 458, to: 469 },
      { from: 519, to: 530 },
    ].forEach((span) => {
      const frames = listFilmFrames(span);
      const dark = drawSignal({ handoff, frames }).map(
        ({ rows, sum, tile, drawn }) => {
          const scrim = strength * (drawn.spotlights[0]?.opacity ?? 0);
          const cards = [rows, sum, tile].map((card) => {
            return card
              ? (card.opacity * card.width * card.height) / (1600 * 1000)
              : 0;
          });
          const covered = cards.reduce((sumOfCards, card) => {
            return sumOfCards + card;
          }, 0);
          // Where a card stands, the scrim has nothing left to darken.
          return covered + (1 - covered) * scrim;
        },
      );
      dark.slice(1).forEach((share, index) => {
        const step = Math.abs(share - dark[index]);
        assert.ok(step <= LARGEST_STEP, `${step} on f${frames[index + 1]}`);
      });
    });
  });
});
