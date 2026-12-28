import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import {
  BUILT_IN_THEME_IDS,
  drawFrame,
  drawFrames,
  drawMarkup,
  findText,
  getFitReport,
  getFrameRange,
  getOpacity,
  getStyle,
  getTextOpacity,
  getTextWidth,
  getTheme,
  getWindows,
  makeSource,
  readPlan,
} from "./windowFilm.fixtures";
import {
  getBlur,
  getBoundsFromQuad,
  getCornersFromBox,
  getQuad,
  getRowInk,
  getSharedArea,
  getWindowRect,
  isInsideContent,
} from "./windowPlaces.fixtures";

const { TextContrast } =
  await import("../../../videoTheme/TextContrast/TextContrast");

const plan = readPlan({ path: "vocabulary/window-entrances" });
/** The first and last frame of each shot, and the name it has to show. */
const CHAPTERS = [
  { name: "Stepped whip", from: 0, to: 89 },
  { name: "Pull-back", from: 90, to: 219 },
  { name: "From both sides", from: 220, to: 339 },
  { name: "Flip and split", from: 340, to: 459 },
] as const;
/** The parts of the dashboard picture that carry its meaning. */
const DASHBOARD_POINTS = {
  titleStart: { x: 0.176, y: 0.075 },
  titleEnd: { x: 0.657, y: 0.12 },
  firstBar: { x: 0.258, y: 0.255 },
  legend: { x: 0.967, y: 0.197 },
  firstName: { x: 0.287, y: 0.645 },
  lastName: { x: 0.915, y: 0.645 },
} as const;

test("each arrival is named in one fixed place on the first frame of its shot", () => {
  const frames = CHAPTERS.flatMap(({ from, to }) => {
    return [from, from + 1, from + 4, Math.round((from + to) / 2), to];
  });
  const drawn = drawFrames({ plan, frames });
  const places = CHAPTERS.flatMap(({ name, from, to }) => {
    return [...drawn].flatMap(([frame, root]) => {
      const isOwn = frame >= from && frame <= to;
      assert.equal(
        getTextOpacity({ root, text: name }),
        isOwn ? 1 : 0,
        `${name} at f${frame}`,
      );
      if (!isOwn) {
        return [];
      }
      const { left, top, height } = getStyle(findText({ root, text: name })!);
      const footnote = findText({
        root,
        text: "Fictional demonstration data",
      })!;
      const footnoteSize = Number.parseFloat(getStyle(footnote)["font-size"]);
      assert.ok(
        Number.parseFloat(top) + Number.parseFloat(height) <=
          1080 - 40 - 1.5 * footnoteSize,
        `${name} stands above the footnote`,
      );
      return [`${left} ${top}`];
    });
  });
  assert.equal(new Set(places).size, 1, "the names share one place");
});

test("the whip clears its four strips on f10 and stands still from f22", () => {
  const drawn = drawFrames({
    plan,
    frames: [3.75, 5, 9, 9.75, 10, 19, 22, 54, 89],
  });
  const getClip = (frame: number): string | undefined => {
    return getStyle(getWindows(drawn.get(frame)!)[0])["clip-path"];
  };
  [5, 9, 9.75].forEach((frame) => {
    assert.ok(getClip(frame), `strips at f${frame}`);
  });
  assert.equal(getClip(10), undefined);
  const rest = getStyle(getWindows(drawn.get(22)!)[0]).transform;
  assert.match(rest, /translateX\(0\.00px\)/);
  [54, 89].forEach((frame) => {
    const [window] = getWindows(drawn.get(frame)!);
    assert.equal(getStyle(window).transform, rest);
    assert.equal(getBlur(window), 0);
  });
  assert.notEqual(
    getStyle(getWindows(drawn.get(19)!)[0]).transform,
    rest,
    "still moving just before it lands",
  );
});

test("the pull-back holds the whole picture until f126 and lands tilted on f154", () => {
  const drawn = drawFrames({
    plan,
    frames: [90, 108, 125.75, 126, 140, 153, 154, 186, 219],
  });
  const getWindow = (frame: number): Element => {
    return getWindows(drawn.get(frame)!)[0];
  };
  [90, 108, 125.75, 126].forEach((frame) => {
    assert.deepEqual(getWindowRect(getWindow(frame)), {
      x: 0,
      y: 0,
      width: 1920,
      height: 1080,
    });
  });
  const rest = getWindow(154).outerHTML;
  assert.notEqual(getWindow(153).outerHTML, rest);
  [186, 219].forEach((frame) => {
    assert.equal(getWindow(frame).outerHTML, rest, `f${frame}`);
  });
});

test("title, bars, legend and names stay inside the window all through the pull-back", () => {
  const frames = [
    90,
    ...getFrameRange({ from: 126, to: 154, step: 0.25 }),
    219,
  ];
  drawFrames({ plan, frames }).forEach((root, frame) => {
    const [window] = getWindows(root);
    Object.entries(DASHBOARD_POINTS).forEach(([part, at]) => {
      assert.ok(
        isInsideContent({ window, at, clearance: 8 }),
        `${part} at f${frame}`,
      );
    });
  });
});

test("both side windows are in the picture on f220 and stand without blur on f240", () => {
  const drawn = drawFrames({ plan, frames: [220, 221, 226, 240, 339] });
  const isOnCanvas = (frame: number): boolean[] => {
    return getWindows(drawn.get(frame)!).map((window) => {
      const { left, right } = getBoundsFromQuad(getQuad(window));
      return right > 0 && left < 1920;
    });
  };
  assert.deepEqual(isOnCanvas(220), [true, true]);
  assert.deepEqual(isOnCanvas(221), [true, true]);
  getWindows(drawn.get(226)!).forEach((window) => {
    assert.ok(getBlur(window) > 0, "still moving before f240");
  });
  const rest = getWindows(drawn.get(240)!);
  rest.forEach((window, side) => {
    assert.match(getStyle(window).transform, /translateX\(0\.00px\)/);
    assert.equal(getBlur(window), 0);
    assert.equal(
      getStyle(getWindows(drawn.get(339)!)[side]).transform,
      getStyle(window).transform,
    );
  });
});

test("labels are not there before their cue, answer it at once and stay", () => {
  [
    { labels: ["Case records", "Facilities"], cue: 240 },
    { labels: ["Dashboard editor", "Dashboard preview"], cue: 383 },
  ].forEach(({ labels, cue }) => {
    const frames = [cue - 5, cue - 0.25, cue, cue + 1, cue + 8, cue + 60];
    const drawn = drawFrames({ plan, frames });
    labels.forEach((text) => {
      const at = (offset: number): number => {
        return getTextOpacity({ root: drawn.get(cue + offset)!, text });
      };
      [-5, -0.25].forEach((offset) => {
        assert.equal(
          findText({ root: drawn.get(cue + offset)!, text }),
          undefined,
          `${text} waits for f${cue}`,
        );
      });
      assert.ok(at(0) > 0.4, `${text} answers f${cue}: ${at(0)}`);
      assert.ok(at(1) > at(0), "it fades in, it does not pop");
      assert.ok(at(1) < 1);
      assert.equal(at(8), 1);
      assert.equal(at(60), 1);
    });
  });
});

test("no figure and no line about a figure is drawn or checked in either pair", () => {
  const drawn = drawFrames({
    plan,
    frames: getFrameRange({ from: 220, to: 459, step: 7 }),
  });
  drawn.forEach((root, frame) => {
    assert.doesNotMatch(root.textContent ?? "", /\d/, `f${frame}`);
    ["Fictional records", "Fictional sites", "Fictional charts"].forEach(
      (text) => {
        assert.equal(findText({ root, text }), undefined, `f${frame}`);
      },
    );
    assert.equal(findText({ root, text: "Published view" }), undefined);
  });
  BUILT_IN_THEME_IDS.forEach((themeId) => {
    assert.doesNotMatch(
      JSON.stringify(getFitReport({ plan, themeId })),
      /tilted-window\.pair/,
    );
  });
});

test("the halves turn as one card, then part without crossing", () => {
  const drawn = drawFrames({
    plan,
    frames: getFrameRange({ from: 340, to: 383, step: 0.25 }),
  });
  const states = [...drawn].map(([frame, root]) => {
    const windows = getWindows(root);
    const [first, second] = windows.map(getQuad);
    const [left, right] = windows.map(getWindowRect);
    assert.ok(
      getSharedArea({ first, second }) <= 0.5,
      `f${frame}: ${getSharedArea({ first, second })}`,
    );
    return {
      frame,
      split: right.x - (left.x + left.width),
      gap: getBoundsFromQuad(second).left - getBoundsFromQuad(first).right,
      turn: getStyle(windows[0].parentElement!).transform,
    };
  });
  const at = (frame: number) => {
    return states.find(propEq("frame", frame))!;
  };
  states.forEach(({ frame, split }) => {
    if (frame <= 368) {
      assert.ok(Math.abs(split) < 0.01, `one seam at f${frame}`);
    } else {
      assert.ok(split > 0, `the gap is open at f${frame}`);
    }
  });
  assert.match(at(368).turn, /translateX\(0\.00px\) rotateY\(0\.000deg\)/);
  assert.doesNotMatch(at(367).turn, /rotateY\(0\.000deg\)/);
  assert.ok(at(382).gap >= 24, `gap ${at(382).gap}`);
  assert.equal(at(382).gap, at(383).gap);
  assert.ok(at(381).gap < at(382).gap);
});

test("a name never touches a window that is painted beside it", () => {
  const frames = [
    ...getFrameRange({ from: 0, to: 23, step: 0.25 }),
    ...getFrameRange({ from: 220, to: 241, step: 0.25 }),
    ...getFrameRange({ from: 340, to: 384, step: 0.25 }),
  ];
  drawFrames({ plan, frames }).forEach((root, frame) => {
    const { name } = CHAPTERS.find(({ from, to }) => {
      return frame >= from && frame <= to;
    })!;
    const ink = getCornersFromBox(getRowInk({ root, text: name }));
    getWindows(root)
      .filter((window) => {
        return getOpacity(window) > 0;
      })
      .forEach((window) => {
        assert.equal(
          getSharedArea({ first: ink, second: getQuad(window) }),
          0,
          `f${frame}`,
        );
      });
  });
});

test("over the full picture the name and the footnote stand on their own ground", () => {
  const { ground } = getTheme(makeSource()).semantic.color.scene;
  const frames = [90, ...getFrameRange({ from: 126, to: 154 }), 219];
  drawFrames({ plan, frames }).forEach((root, frame) => {
    const chapter = findText({ root, text: "Pull-back" })!;
    const plate = chapter.previousElementSibling!;
    const { left, top, width, height, background } = getStyle(plate);
    const [x, y, across, down] = [left, top, width, height].map(
      Number.parseFloat,
    );
    assert.equal(background, ground, `f${frame}`);
    const ink = getRowInk({ root, text: "Pull-back" });
    assert.ok(x <= ink.left && y < ink.top && x + across > ink.right);
    assert.equal(y + down, 1080, "it reaches the frame's edge");
    const paintOrder = Array.from(root.querySelectorAll("*"));
    const [window] = getWindows(root);
    const footnote = findText({ root, text: "Fictional demonstration data" })!;
    assert.ok(paintOrder.indexOf(plate) > paintOrder.indexOf(window));
    assert.ok(paintOrder.indexOf(footnote) > paintOrder.indexOf(plate));
    if (frame >= 154) {
      assert.ok(
        x + across < getBoundsFromQuad(getQuad(window)).left,
        "the landed window is clear of it",
      );
    }
  });
});

test("names, labels and the footnote read on both fields, and the footnote stays the quiet one", () => {
  BUILT_IN_THEME_IDS.forEach((themeId) => {
    const source = makeSource({ themeId });
    [
      { frame: 40, texts: ["Stepped whip"] },
      { frame: 300, texts: ["From both sides", "Case records", "Facilities"] },
      { frame: 440, texts: ["Flip and split", "Dashboard preview"] },
    ].forEach(({ frame, texts }) => {
      const root = drawFrame({ plan, frame, source });
      const shell = Array.from(root.querySelectorAll("*")).find((element) => {
        const { background, color } = getStyle(element);
        return background && color;
      })!;
      const { background, color } = getStyle(shell);
      const getRatio = (text: string): number => {
        const { color: own = color } = getStyle(findText({ root, text })!);
        return TextContrast.getContrastRatioFromColors({
          foreground: own,
          background,
        });
      };
      const quiet = getRatio("Fictional demonstration data");
      assert.ok(quiet >= 4.5, `${themeId} footnote at f${frame}: ${quiet}`);
      texts.forEach((text) => {
        assert.ok(getRatio(text) >= 4.5, `${themeId} ${text}`);
        assert.ok(getRatio(text) > quiet, `${themeId} ${text} leads`);
      });
    });
  });
});

test("every hold is still, and a frame does not depend on the frames before it", () => {
  [
    // The headline of the second shot arrives from f156 on.
    { from: 170, to: 219 },
    { from: 249, to: 339 },
    { from: 392, to: 459 },
  ].forEach(({ from, to }) => {
    const [first, ...others] = drawMarkup({
      plan,
      frames: [from, from + 1, Math.round((from + to) / 2), to],
    });
    others.forEach((markup) => {
      assert.equal(markup, first, `f${from} to f${to}`);
    });
  });
  const cues = [3, 7, 120, 140, 154, 224, 240, 241, 342, 367, 374, 383, 385];
  const forward = drawMarkup({ plan, frames: cues });
  const backward = drawMarkup({
    plan,
    frames: cues.slice().reverse(),
  }).reverse();
  assert.deepEqual(backward, forward);
  const shuffled = [5, 0, 9, 2, 12, 7, 1, 10, 4, 11, 3, 8, 6];
  const mixed = drawMarkup({
    plan,
    frames: shuffled.map((index) => {
      return cues[index];
    }),
  });
  shuffled.forEach((index, position) => {
    assert.equal(mixed[position], forward[index]);
  });
  assert.equal(drawMarkup({ plan, frames: [374] })[0], forward[10]);
});
