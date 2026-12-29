import assert from "node:assert/strict";
import test from "node:test";
import {
  BUILT_IN_THEME_IDS,
  findText,
  getFrameRange,
  getStyle,
  getWindows,
  makeSource,
  readPlan,
} from "../../../scenes/TiltedWindowScene/__tests__/windowFilm.fixtures";
import { getPaintedPicturePoint } from "../../../scenes/TiltedWindowScene/__tests__/windowPlaces.fixtures";
import { THEME_ROWS } from "../../../scenes/TiltedWindowScene/__tests__/windowThemeRows.fixtures";
import {
  drawFilm,
  getCompleteTexts,
  getShotLayers,
  getTextColor,
  getTextContrast,
  getPaintedTexts,
  isSamePicture,
} from "./filmPicture.fixtures";

const PATH = "vocabulary/stepped-column-wipe";
const plan = readPlan({ path: PATH });

const SOURCES = "Bring every source into one workspace".split(" ");
const MODEL = "Model cases, visits and facilities once".split(" ");
const EXPLORE = ["Explore it", "anywhere", "Explorer"];
const SHARE = "Share what you find".split(" ");
const FOOTNOTE = "Fictional demonstration data";

/** The bars of the captured chart, as fractions of its width. */
const BARS = [
  [341, 484],
  [521, 664],
  [700, 843],
  [880, 1023],
  [1060, 1203],
  [1239, 1382],
].map(([left, right]) => {
  return { left: left / 1440, right: right / 1440 };
});
/** A height at which all six bars are filled. */
const BAR_ROW = 800 / 900;

/** The corners of the mask over the incoming shot, in percent. */
function _getMaskPoints(shot: Element): Array<{ x: number; y: number }> {
  const [, points = ""] =
    /^polygon\((.+)\)$/.exec(getStyle(shot)["clip-path"] ?? "") ?? [];
  return points
    .split(", ")
    .filter(Boolean)
    .map((point) => {
      const [x, y] = point.split(" ").map(Number.parseFloat);
      return { x, y };
    });
}

/** How far each column covers the frame, 0 to 1, from left to right. */
function _getColumnReach(shot: Element): number[] {
  const [corner, ...rest] = _getMaskPoints(shot);
  return rest.slice(0, -1).flatMap(({ y }, index) => {
    return index % 2 === 0 ? [Math.abs(corner.y - y) / 100] : [];
  });
}

/** Where the bars of the chart in a shot are painted. */
function _getPaintedBars(
  shot: Element,
): Array<{ left: number; right: number; width: number }> {
  const [window] = getWindows(shot);
  return BARS.map((bar) => {
    const [left, right] = [bar.left, bar.right].map((x) => {
      return getPaintedPicturePoint({ window, at: { x, y: BAR_ROW } }).x;
    });
    return { left, right, width: right - left };
  });
}

/** The study with its last shot handed over in another way. */
function _readPlanWithLastWipe(transition: Readonly<object>) {
  return readPlan({
    path: PATH,
    change: (raw) => {
      const [share, ...others] = [...raw.shots].reverse();
      return {
        ...raw,
        shots: [
          ...others.reverse(),
          { ...share, transition: { ...share.transition, ...transition } },
        ],
      };
    },
  });
}

test("the first statement is complete on f0 and nothing moves until the wipe", () => {
  const drawn = drawFilm({
    plan,
    frames: [0, 0.25, ...getFrameRange({ from: 1, to: 69 })],
  });
  assert.deepEqual(getCompleteTexts(drawn.get(0)!), SOURCES);
  drawn.forEach((root, frame) => {
    assert.ok(
      isSamePicture({ first: root, second: drawn.get(0)! }),
      `f${frame}`,
    );
  });
});

test("under any theme each new shot has all its words on the frame its wipe ends", () => {
  THEME_ROWS.forEach(({ name, source }) => {
    const drawn = drawFilm({
      plan,
      frames: [79, 79.75, 80, 163, 163.75, 164, 293, 293.75, 294],
      source,
    });
    [
      { before: [79, 79.75], end: 80, words: MODEL },
      { before: [163, 163.75], end: 164, words: EXPLORE },
      { before: [293, 293.75], end: 294, words: SHARE },
    ].forEach(({ before, end, words }) => {
      before.forEach((frame) => {
        const { incoming } = getShotLayers(drawn.get(frame)!);
        assert.deepEqual(
          getPaintedTexts(incoming).filter(({ text }) => {
            return text !== FOOTNOTE;
          }),
          [],
          `${name}: f${frame}`,
        );
      });
      const { incoming, outgoing } = getShotLayers(drawn.get(end)!);
      const readable = getCompleteTexts(incoming);
      words.forEach((word) => {
        assert.ok(readable.includes(word), `${name}: ${word} on f${end}`);
      });
      assert.equal(outgoing, undefined, `${name}: f${end}`);
      assert.equal(getStyle(incoming)["clip-path"], undefined);
      assert.doesNotMatch(drawn.get(end)!.innerHTML, /NaN/);
    });
  });
});

test("the new statements stand still until the next wipe", () => {
  const drawn = drawFilm({
    plan,
    frames: [80, 81, 95, 120, 149, 294, 295, 310, 330, 359],
  });
  [
    [81, 80],
    [95, 80],
    [120, 80],
    [149, 80],
    [295, 294],
    [310, 294],
    [330, 294],
    [359, 294],
  ].forEach(([frame, first]) => {
    assert.ok(
      isSamePicture({ first: drawn.get(frame)!, second: drawn.get(first)! }),
      `f${frame}`,
    );
  });
});

test("the window and its words stand still from f164 to f249", () => {
  const drawn = drawFilm({
    plan,
    frames: getFrameRange({ from: 164, to: 249 }),
  });
  drawn.forEach((root, frame) => {
    assert.ok(
      isSamePicture({ first: root, second: drawn.get(164)! }),
      `f${frame}`,
    );
  });
  assert.deepEqual(getCompleteTexts(drawn.get(164)!), [...EXPLORE, FOOTNOTE]);
});

test("the wipes start bottom left, top right and bottom left", () => {
  const drawn = drawFilm({ plan, frames: [73, 152, 276] });
  const reaches = [73, 152, 276].map((frame) => {
    const { incoming } = getShotLayers(drawn.get(frame)!);
    return {
      edge: _getMaskPoints(incoming)[0].y,
      reach: _getColumnReach(incoming),
    };
  });
  assert.deepEqual(
    reaches.map(({ edge, reach }) => {
      return { edge, numColumns: reach.length };
    }),
    [
      { edge: 100, numColumns: 8 },
      { edge: 0, numColumns: 6 },
      { edge: 100, numColumns: 12 },
    ],
  );
  const [first, second, third] = reaches.map(({ reach }) => {
    return reach;
  });
  [first, [...second].reverse(), third].forEach((reach) => {
    assert.ok(reach[0] > 0.2);
    reach.slice(1).forEach((value, index) => {
      assert.ok(value < reach[index] || value === 0, reach.join());
    });
  });
});

test("the column edges keep their places while the chart drifts away below", () => {
  const drawn = drawFilm({
    plan,
    frames: getFrameRange({ from: 270, to: 293.75, step: 0.25 }),
  });
  drawn.forEach((root, frame) => {
    const { incoming, outgoing } = getShotLayers(root);
    const edges = _getMaskPoints(incoming)
      .slice(1, -1)
      .map(({ x }) => {
        return (x / 100) * 1920;
      });
    assert.equal(edges.length, 24, `f${frame}`);
    edges.forEach((x, index) => {
      const authored = Math.ceil(index / 2) * 160;
      assert.ok(Math.abs(x - authored) <= 1, `f${frame}: ${x} for ${authored}`);
    });
    assert.equal(
      getStyle(incoming).transform,
      undefined,
      "only the shot drifts",
    );
    assert.match(getStyle(outgoing!).transform, /^translateX\(-?[\d.]+px\)$/);
  });
  const { outgoing } = getShotLayers(drawn.get(293)!);
  assert.ok(Number.parseFloat(getStyle(outgoing!).transform.slice(11)) < -250);
});

test("a frozen chart holds its last frame while a playing one keeps moving under the wipe", () => {
  const [frozen, playing] = ["frozen", "playing"].map((outgoing) => {
    return drawFilm({
      plan: _readPlanWithLastWipe({ outgoing, outgoingDrift: undefined }),
      frames: [270, 275, 284],
    });
  });
  // The same shot, long enough to reach the frames a wipe borrows from it.
  const alone = drawFilm({
    plan: readPlan({
      path: PATH,
      change: (raw) => {
        return {
          ...raw,
          shots: raw.shots.map((shot: { id: string }) => {
            return shot.id === "explore"
              ? { ...shot, durationInFrames: 160 }
              : shot;
          }),
        };
      },
    }),
    frames: [119, 120, 125, 134].map((frame) => {
      return 150 + frame;
    }),
  });
  const isSameShot = ({
    outgoing,
    local,
  }: Readonly<{ outgoing: Element; local: number }>): boolean => {
    const { incoming } = getShotLayers(alone.get(150 + local)!);
    return isSamePicture({ first: outgoing, second: incoming });
  };
  [
    { frame: 270, local: 120 },
    { frame: 275, local: 125 },
    { frame: 284, local: 134 },
  ].forEach(({ frame, local }) => {
    const held = getShotLayers(frozen.get(frame)!).outgoing!;
    const moved = getShotLayers(playing.get(frame)!).outgoing!;
    assert.ok(
      isSameShot({ outgoing: held, local: 119 }),
      `frozen on f${frame}`,
    );
    assert.ok(isSameShot({ outgoing: moved, local }), `playing on f${frame}`);
  });
  const still = _getPaintedBars(getShotLayers(frozen.get(284)!).outgoing!);
  const moving = _getPaintedBars(getShotLayers(playing.get(284)!).outgoing!);
  still.forEach((bar, index) => {
    const change = moving[index].width - bar.width;
    assert.ok(change >= 8, `bar ${index + 1} changes by ${change}`);
  });
  // The study itself lets its chart play on.
  const [shipped] = drawFilm({ plan, frames: [284] }).values();
  _getPaintedBars(getShotLayers(shipped).outgoing!).forEach((bar, index) => {
    assert.equal(bar.width, moving[index].width, `bar ${index + 1}`);
  });
});

test("a frozen chart that drifts slides away as one unchanging picture", () => {
  const drawn = drawFilm({
    plan: _readPlanWithLastWipe({ outgoing: "frozen" }),
    frames: getFrameRange({ from: 270, to: 293, step: 0.5 }),
  });
  const shots = [...drawn.values()].map((root) => {
    return getShotLayers(root).outgoing!;
  });
  const places = shots.map((shot) => {
    return Number.parseFloat(getStyle(shot).transform?.slice(11) ?? "0");
  });
  shots.forEach((shot, index) => {
    // The drift and its blur belong to the layer, not to what it shows.
    assert.ok(
      isSamePicture({ first: shot, second: shots[0] }),
      `f${270 + index / 2}`,
    );
    if (index > 0) {
      assert.ok(places[index] <= places[index - 1], places.join());
    }
  });
  assert.ok(places[0] > -20 && places.at(-1)! < -250, places.join());
});

test("the camera is still a steady push once the chart has been read", () => {
  const frames = getFrameRange({ from: 249, to: 269 });
  const drawn = drawFilm({ plan, frames });
  const widths = frames.map((frame) => {
    return _getPaintedBars(getShotLayers(drawn.get(frame)!).incoming)[0].width;
  });
  widths.slice(1).forEach((width, index) => {
    const isBeforePush = frames[index + 1] <= 264;
    assert.equal(width > widths[index], !isBeforePush, `f${frames[index + 1]}`);
  });
});

test("every word stands out from its field in the built-in themes", () => {
  BUILT_IN_THEME_IDS.forEach((themeId) => {
    const drawn = drawFilm({
      plan,
      frames: [0, 80, 164, 294],
      source: makeSource({ themeId }),
    });
    drawn.forEach((root, frame) => {
      const { incoming } = getShotLayers(root);
      const texts = getCompleteTexts(incoming);
      assert.ok(texts.length >= 4, `${themeId} f${frame}: ${texts.join()}`);
      texts.forEach((text) => {
        const ratio = getTextContrast(findText({ root: incoming, text })!);
        assert.ok(ratio >= 3, `${themeId} f${frame}: ${text} at ${ratio}`);
      });
    });
    const [plain, emphasized] = ["facilities", "once"].map((text) => {
      return getTextColor(findText({ root: drawn.get(80)!, text })!);
    });
    assert.notEqual(emphasized, plain, `${themeId}: "once" stands out`);
  });
});
