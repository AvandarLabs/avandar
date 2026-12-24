import assert from "node:assert/strict";
import test from "node:test";
import {
  BUILT_IN_THEME_IDS,
  drawFrame,
  drawFrames,
  findText,
  getOpacity,
  getPaintedRole,
  getStyle,
  getTextOpacity,
  getTextWidth,
  getTheme,
  getWindows,
  makeSource,
  readPlan,
} from "./windowFilm.fixtures";
import {
  getBoundsFromQuad,
  getCornersFromBox,
  getPictureRect,
  getQuad,
  getSharedArea,
  getWindowRect,
  type Box,
} from "./windowPlaces.fixtures";
import { THEME_ROWS, TYPE_ROWS } from "./windowThemeRows.fixtures";
import type {
  ResolvedVideoTheme,
  VideoThemeSource,
} from "../../../videoTheme/videoTheme.types";

const entrances = readPlan({ path: "vocabulary/window-entrances" });
const tour = readPlan({ path: "vocabulary/tilted-window" });

function _toNumber(length: string | undefined): number {
  return Number.parseFloat(length ?? "0");
}

/** The ink of one line: its text's width, one em around its row's middle. */
function _getInk({
  root,
  text,
  theme,
}: Readonly<{
  root: Element;
  text: string;
  theme: ResolvedVideoTheme;
}>): Box {
  const element = findText({ root, text })!;
  const style = getStyle(element);
  const fontSize = _toNumber(style["font-size"]);
  const role =
    text === "Fictional demonstration data"
      ? theme.semantic.text.stage.sceneBody
      : theme.semantic.text.stage.windowHeadline;
  const left =
    text === "Fictional demonstration data"
      ? 0.062 * 1920
      : _toNumber(style.left);
  const width = getTextWidth({
    text,
    fontSize,
    role: getPaintedRole({ element, role }),
  });
  const isFootnote = text === "Fictional demonstration data";
  const rows = isFootnote ? Math.ceil(width / (1920 - left)) : 1;
  const rowHeight = style.height
    ? _toNumber(style.height)
    : fontSize * (style["line-height"] ? Number(style["line-height"]) : 1.55);
  const top = isFootnote ? 1080 - 40 - rows * rowHeight : _toNumber(style.top);
  const middle = top + (rows * rowHeight) / 2;
  const half = (rows * fontSize) / 2;
  return {
    left,
    right: Math.min(1920, left + width),
    top: middle - half,
    bottom: middle + half,
  };
}

function _isApart({
  first,
  second,
}: Readonly<{ first: Box; second: Box }>): boolean {
  return (
    getSharedArea({
      first: getCornersFromBox(first),
      second: getCornersFromBox(second),
    }) === 0
  );
}

const CHAPTER_FRAMES = [
  { frame: 0, name: "Stepped whip" },
  { frame: 90, name: "Pull-back" },
  { frame: 220, name: "From both sides" },
  { frame: 340, name: "Flip and split" },
];
const FOOTNOTE = "Fictional demonstration data";

test("under every theme extreme a name is complete at once and stands clear", () => {
  THEME_ROWS.forEach(({ name: row, source }) => {
    const theme = getTheme(source);
    const drawn = drawFrames({
      plan: entrances,
      frames: [0, 89, 90, 219, 220, 339, 340, 341, 343, 345, 350, 382, 459],
      source,
    });
    CHAPTER_FRAMES.forEach(({ frame, name }) => {
      const root = drawn.get(frame)!;
      assert.equal(getTextOpacity({ root, text: name }), 1, `${row} ${name}`);
      const ink = _getInk({ root, text: name, theme });
      assert.ok(ink.top >= 0 && ink.bottom <= 1080, `${row} ${name}`);
      assert.ok(ink.right <= 0.332 * 1920 + 1, `${row} ${name}: ${ink.right}`);
      assert.ok(
        _isApart({
          first: ink,
          second: _getInk({ root, text: FOOTNOTE, theme }),
        }),
        `${row}: ${name} and the footnote`,
      );
    });
    [
      { frames: [89], name: "Stepped whip" },
      { frames: [219], name: "Pull-back" },
      { frames: [339], name: "From both sides" },
      { frames: [340, 341, 343, 345, 350, 382, 459], name: "Flip and split" },
    ].forEach(({ frames, name }) => {
      frames.forEach((frame) => {
        const root = drawn.get(frame)!;
        const ink = getCornersFromBox(_getInk({ root, text: name, theme }));
        getWindows(root).forEach((window) => {
          const shared = getSharedArea({ first: ink, second: getQuad(window) });
          assert.equal(shared, 0, `${row}: ${name} at f${frame}`);
        });
      });
    });
  });
});

test("under every theme extreme pair labels keep their cue and their column", () => {
  THEME_ROWS.forEach(({ name: row, source }) => {
    const theme = getTheme(source);
    [
      { labels: ["Case records", "Facilities"], cue: 240, end: 339 },
      {
        labels: ["Dashboard editor", "Dashboard preview"],
        cue: 383,
        end: 459,
      },
    ].forEach(({ labels, cue, end }) => {
      const drawn = drawFrames({
        plan: entrances,
        frames: [cue - 0.25, cue, end],
        source,
      });
      labels.forEach((text) => {
        assert.equal(
          findText({ root: drawn.get(cue - 0.25)!, text }),
          undefined,
        );
        const atCue = getTextOpacity({ root: drawn.get(cue)!, text });
        assert.ok(atCue > 0, `${row}: ${text} on f${cue}`);
        assert.equal(getTextOpacity({ root: drawn.get(end)!, text }), 1);
      });
      const root = drawn.get(end)!;
      const [left, right] = labels.map((text) => {
        return _getInk({ root, text, theme });
      });
      assert.ok(left.right < right.left, `${row}: ${left.right}`);
      assert.ok(right.right < 1920 - 40, `${row}: ${right.right}`);
      [left, right].forEach((ink) => {
        getWindows(root).forEach((window) => {
          assert.equal(
            getSharedArea({
              first: getCornersFromBox(ink),
              second: getQuad(window),
            }),
            0,
            `${row}: a label and a window at f${end}`,
          );
        });
      });
    });
  });
});

test("a pair label is sized by the letters it paints, not by spacing it leaves out", () => {
  const long = "Dashboards by district and week of reporting";
  const plan = readPlan({
    path: "vocabulary/window-entrances",
    change: (raw) => {
      raw.shots[3].props.pair[1].label = long;
      return raw;
    },
  });
  // From the right column's text edge to 4% short of the frame's edge.
  const room = 1920 * (1 - 0.04 - 0.552 - 0.027);
  BUILT_IN_THEME_IDS.forEach((themeId) => {
    const source = makeSource({ themeId });
    const { windowHeadline: role } = getTheme(source).semantic.text.stage;
    const root = drawFrame({ plan, frame: 440, source });
    const element = findText({ root, text: long })!;
    const width = getTextWidth({
      text: long,
      fontSize: _toNumber(getStyle(element)["font-size"]),
      role: getPaintedRole({ element, role }),
    });
    assert.ok(width <= room, `${themeId}: ${width} in ${room}`);
  });
  const sizes = [undefined, 0.4].map((letterSpacing) => {
    const source = makeSource({
      semantic: { text: { stage: { windowHeadline: { letterSpacing } } } },
    });
    const root = drawFrame({ plan: entrances, frame: 440, source });
    const element = findText({ root, text: "Dashboard preview" })!;
    assert.equal(getStyle(element)["letter-spacing"], undefined);
    return getStyle(element)["font-size"];
  });
  assert.equal(sizes[1], sizes[0], "spacing it leaves out does not shrink it");
});

test("no curve or tempo takes the halves through each other or parts them early", () => {
  THEME_ROWS.forEach(({ name: row, source }) => {
    const frames = Array.from({ length: 87 }, (_, step) => {
      return 340 + step / 2;
    });
    const drawn = drawFrames({ plan: entrances, frames, source });
    const splits = frames.map((frame) => {
      const windows = getWindows(drawn.get(frame)!);
      const [first, second] = windows.map(getQuad);
      assert.ok(
        getSharedArea({ first, second }) <= 0.5,
        `${row}: overlap at f${frame}`,
      );
      const [left, right] = windows.map(getWindowRect);
      return right.x - left.x - left.width;
    });
    splits.forEach((split, index) => {
      const frame = frames[index];
      assert.ok(frame > 368 || Math.abs(split) < 0.01, `${row}: f${frame}`);
      assert.ok(
        index === 0 || split >= splits[index - 1] - 0.01,
        `${row}: runs back at f${frame}`,
      );
    });
    assert.ok(splits[frames.indexOf(369)] > 0, `${row}: answers f368`);
    const [first, second] = getWindows(drawn.get(382)!).map((window) => {
      return getBoundsFromQuad(getQuad(window));
    });
    assert.ok(second.left - first.right >= 24, `${row}: gap at f382`);
  });
});

test("under every theme extreme the outline keeps its cue and frames one row", () => {
  THEME_ROWS.forEach(({ name: row, source }) => {
    const drawn = drawFrames({
      plan: tour,
      frames: [261.75, 262, 279.75, 280, 389],
      source,
    });
    const find = (frame: number): Element | undefined => {
      return Array.from(drawn.get(frame)!.querySelectorAll("*")).find(
        (element) => {
          return /solid/.test(getStyle(element).border ?? "");
        },
      );
    };
    assert.equal(find(261.75), undefined, row);
    assert.ok(getOpacity(find(262)!) > 0, `${row}: shows on f262`);
    assert.equal(getOpacity(find(389)!), 1, row);
    const style = getStyle(find(389)!);
    const line = _toNumber(style.border);
    const picture = getPictureRect({ window: getWindows(drawn.get(389)!)[0] });
    const [top, bottom] = [
      _toNumber(style.top),
      _toNumber(style.top) + _toNumber(style.height),
    ];
    assert.ok(line > 0, row);
    assert.ok(top + line < 0.0705 * picture.height, `${row}: over the text`);
    assert.ok(bottom - line > 0.0865 * picture.height, `${row}: over the text`);
    assert.ok(top > 0.0365 * picture.height, `${row}: over the header`);
    assert.ok(bottom < 0.127 * picture.height, `${row}: over row 002`);
    assert.equal(getWindows(drawn.get(279.75)!).length, 1, row);
    assert.equal(getWindows(drawn.get(280)!).length, 2, row);
  });
});

/** The painted right edge of every line of a headline, however it wraps. */
function _getHeadlineRights({
  root,
  lines,
  theme,
}: Readonly<{
  root: Element;
  lines: readonly string[];
  theme: ResolvedVideoTheme;
}>): number[] {
  const words = lines.join(" ");
  const column = Array.from(root.querySelectorAll("div")).find((element) => {
    return words.startsWith(element.firstElementChild?.textContent || "\n");
  })!;
  const [first] = Array.from(column.children);
  // The subtitle below the lines has a size of its own.
  const drawn = Array.from(column.children).filter((element) => {
    return getStyle(element)["font-size"] === getStyle(first)["font-size"];
  });
  assert.equal(
    drawn
      .map((element) => {
        return element.textContent;
      })
      .join(" "),
    words,
    "every word is drawn",
  );
  return drawn.map((element) => {
    return (
      0.062 * 1920 +
      getTextWidth({
        text: element.textContent!,
        fontSize: _toNumber(getStyle(element)["font-size"]),
        role: theme.semantic.text.stage.windowHeadline,
      })
    );
  });
}

test("no studio face and no wide letters carry a study headline into a window, pushed in or not", () => {
  // Classic and Avandar only estimate widths, too wide for a gap this small.
  // The study's own test measures its title there with the real face.
  const measured = ["figtree-studio", "inter-studio"];
  THEME_ROWS.filter(({ name }) => {
    return name.startsWith("letters") || measured.includes(name);
  }).forEach(({ name: row, source }) => {
    const theme = getTheme(source);
    [
      { plan: entrances, frame: 89, lines: ["Ask the", "question"] },
      { plan: entrances, frame: 219, lines: ["Then step", "back"] },
      { plan: tour, frame: 90, lines: ["Import a", "spreadsheet"] },
      { plan: tour, frame: 229, lines: ["See where", "it lands"] },
      { plan: tour, frame: 389, lines: ["Open the", "record"] },
    ].forEach(({ plan, frame, lines }) => {
      const root = drawFrame({ plan, frame, source });
      const { left } = getBoundsFromQuad(getQuad(getWindows(root)[0]));
      _getHeadlineRights({ root, lines, theme }).forEach((right) => {
        assert.ok(right < left, `${row}: ${lines[0]} at ${right}, ${left}`);
      });
    });
  });
});

test("three lines of forty characters stay beside the window, pushed in or not", () => {
  const lines = [
    "Follow every shipment from port to ward",
    "Compare each district with last season",
    "Share one page that everybody can read",
  ];
  const plan = readPlan({
    path: "vocabulary/tilted-window",
    change: (raw) => {
      raw.shots[0].props.headlines[1].lines = lines;
      return raw;
    },
  });
  BUILT_IN_THEME_IDS.forEach((themeId) => {
    const source = makeSource({ themeId });
    const theme = getTheme(source);
    [150, 229].forEach((frame) => {
      const root = drawFrame({ plan, frame, source });
      const { left } = getBoundsFromQuad(getQuad(getWindows(root)[0]));
      _getHeadlineRights({ root, lines, theme }).forEach((right) => {
        assert.ok(right < left, `${themeId} f${frame}: ${right}, ${left}`);
      });
    });
  });
});
