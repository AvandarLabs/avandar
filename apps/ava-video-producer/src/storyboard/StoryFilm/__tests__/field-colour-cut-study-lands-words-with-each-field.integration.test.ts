import assert from "node:assert/strict";
import test from "node:test";
import {
  BUILT_IN_THEME_IDS,
  findText,
  getAncestors,
  getFrameRange,
  getStyle,
  getTheme,
  makeSource,
  readPlan,
} from "../../../scenes/TiltedWindowScene/__tests__/windowFilm.fixtures";
import { THEME_ROWS } from "../../../scenes/TiltedWindowScene/__tests__/windowThemeRows.fixtures";
import {
  drawFilm,
  getCompleteTexts,
  getPaintedTexts,
  getPicture,
  getShotLayers,
  getTextColor,
  getTextContrast,
  isSamePicture,
} from "./filmPicture.fixtures";
import type { VideoThemeSource } from "../../../videoTheme/videoTheme.types";

const plan = readPlan({ path: "vocabulary/field-colour-cut" });

const LABEL = "Districts reporting this week";
const NOTE = "Fictional demonstration data";
const FIELDS = [
  { first: 0, last: 59, words: ["Cases,", "visits,", "facilities"] },
  { first: 60, last: 119, words: ["One", "model"] },
  { first: 120, last: 129, words: [LABEL, "0", NOTE] },
];

function _toNumber(length: string | undefined): number {
  return Number.parseFloat(length ?? "0");
}

/** The number on the card: the one text that is only digits. */
function _getFigure(root: Element): number {
  const [figure] = getPaintedTexts(root).filter(({ text }) => {
    return /^[\d,.]+$/.test(text);
  });
  return Number(figure.text);
}

/** The frame with its number left out, to compare everything around it. */
function _getPictureAroundFigure(root: Element): string {
  return getPicture(root).replace(/>[\d,.]+</, "><");
}

function _getContrast({
  root,
  text,
}: Readonly<{ root: Element; text: string }>): number {
  return getTextContrast(findText({ root, text })!);
}

/** The height of one row of text, from its own style. */
function _getRowHeight(element: Element): number {
  const styles = getAncestors(element).map(getStyle);
  const [size, height] = ["font-size", "line-height"].map((name) => {
    return styles.find((style) => {
      return style[name];
    })![name];
  });
  return height.endsWith("px")
    ? _toNumber(height)
    : _toNumber(height) * _toNumber(size);
}

/** Where the middle of the name and the number stands on the canvas. */
function _getMetricMiddle(root: Element): number {
  const card = getStyle(root.querySelector("section")!);
  const middle = _toNumber(card.top) + _toNumber(card.height) / 2;
  const label = _getRowHeight(findText({ root, text: LABEL })!);
  const figure = getStyle(root.querySelector(".metricFigurediv1")!);
  const gap = _toNumber(figure.margin);
  const note = _getRowHeight(findText({ root, text: NOTE })!);
  const nameAndNumber = label + gap + _toNumber(figure.height);
  // The stack is centered in its card, so the note pulls the rest up.
  return middle - (nameAndNumber + gap + note) / 2 + nameAndNumber / 2;
}

/** Where the middle of a statement of one line stands on the canvas. */
function _getStatementMiddle(root: Element): number {
  const box = getAncestors(getPaintedTexts(root)[0].element)
    .map(getStyle)
    .find((style) => {
      return style.top && style["justify-content"] === "center";
    })!;
  return _toNumber(box.top) + _toNumber(box.height) / 2;
}

function _drawOpenings(source?: VideoThemeSource): Map<number, Element> {
  return drawFilm({ plan, frames: [0, 60, 120], source });
}

test("under any theme every field arrives with all its words, and only with them", () => {
  THEME_ROWS.forEach(({ name, source }) => {
    const drawn = drawFilm({
      plan,
      frames: [0, 59.75, 60, 119.75, 120],
      source,
    });
    [
      { frame: 0, field: 0 },
      { frame: 59.75, field: 0 },
      { frame: 60, field: 1 },
      { frame: 119.75, field: 1 },
      { frame: 120, field: 2 },
    ].forEach(({ frame, field }) => {
      const root = drawn.get(frame)!;
      const { words } = FIELDS[field];
      assert.deepEqual(getCompleteTexts(root), words, `${name}: f${frame}`);
      assert.equal(getPaintedTexts(root).length, words.length);
      assert.equal(getShotLayers(root).outgoing, undefined);
      assert.doesNotMatch(root.innerHTML, /NaN/);
    });
  });
});

test("each field and its words stand still until the next cut or the count", () => {
  FIELDS.forEach(({ first, last }) => {
    const frames = getFrameRange({ from: first, to: last });
    drawFilm({ plan, frames }).forEach((root, frame, drawn) => {
      const isSame = isSamePicture({ first: root, second: drawn.get(first)! });
      assert.ok(isSame, `f${frame}`);
    });
  });
});

test("the number runs from f130 to f160 on every curve and nothing else moves", () => {
  const allFrames = getFrameRange({ from: 129, to: 161 });
  const someFrames = [129, 130, 132, 137, 145, 153, 159, 160, 161];
  // A count at one even pace is the last to get to its end.
  const evenPace = makeSource({
    semantic: { motion: { reveal: { easing: [0, 0, 1, 1] } } },
  });
  const rows = [...THEME_ROWS, { name: "even-pace", source: evenPace }];
  rows.forEach(({ name, source }) => {
    const frames = name === "classic" ? allFrames : someFrames;
    const drawn = drawFilm({ plan, frames, source });
    const figures = frames.map((frame) => {
      return _getFigure(drawn.get(frame)!);
    });
    assert.deepEqual(figures.slice(0, 2), [0, 0], `${name}: f129 and f130`);
    assert.deepEqual(figures.slice(-2), [42, 42], `${name}: f160 and f161`);
    assert.ok(new Set(figures).size >= 5, `${name}: ${figures.join()}`);
    figures.slice(1).forEach((figure, index) => {
      assert.ok(figure >= figures[index], `${name}: ${figures.join()}`);
    });
    const around = _getPictureAroundFigure(drawn.get(129)!);
    frames.forEach((frame) => {
      const picture = _getPictureAroundFigure(drawn.get(frame)!);
      assert.ok(picture === around, `${name}: f${frame}`);
    });
  });
});

test("the final number holds to the last frame", () => {
  const drawn = drawFilm({
    plan,
    frames: getFrameRange({ from: 160, to: 209 }),
  });
  assert.equal(_getFigure(drawn.get(160)!), 42);
  drawn.forEach((root, frame) => {
    const isSame = isSamePicture({ first: root, second: drawn.get(160)! });
    assert.ok(isSame, `f${frame}`);
  });
});

test("the name and the number stand where the two statements stood", () => {
  BUILT_IN_THEME_IDS.forEach((themeId) => {
    const drawn = _drawOpenings(makeSource({ themeId }));
    const metric = _getMetricMiddle(drawn.get(120)!);
    [0, 60].forEach((frame) => {
      const offset = Math.abs(metric - _getStatementMiddle(drawn.get(frame)!));
      assert.ok(offset <= 40, `${themeId}: ${offset} units from f${frame}`);
    });
  });
});

test("every word stands out from its field in the built-in themes", () => {
  BUILT_IN_THEME_IDS.forEach((themeId) => {
    const drawn = _drawOpenings(makeSource({ themeId }));
    FIELDS.forEach(({ first, words }) => {
      words.forEach((text) => {
        const ratio = _getContrast({ root: drawn.get(first)!, text });
        assert.ok(ratio >= 3, `${themeId}: ${text} at ${ratio}`);
      });
    });
    const [plain, emphasized] = ["One", "model"].map((text) => {
      return getTextColor(findText({ root: drawn.get(60)!, text })!);
    });
    assert.notEqual(emphasized, plain, `${themeId}: "model" stands out`);
    const metric = drawn.get(120)!;
    const [name, number, note] = [LABEL, "0", NOTE].map((text) => {
      return _getContrast({ root: metric, text });
    });
    assert.ok(note >= 4.5, `${themeId}: the note at ${note}`);
    assert.ok(name <= number, `${themeId}: ${name} against ${number}`);
    assert.ok(note <= number, `${themeId}: ${note} against ${number}`);
    const accents = getTheme(makeSource({ themeId })).mantine.colors.primary;
    const color = getTextColor(findText({ root: metric, text: "0" })!);
    assert.equal(color, accents[6], `${themeId}: the number's own color`);
  });
});

test("the plain word and the card stay readable with a light accent", () => {
  ["#ffffff", "#ffe08a"].forEach((accent) => {
    const semantic = { color: { accent, scene: { brand: accent } } };
    const drawn = _drawOpenings(makeSource({ semantic }));
    [
      { frame: 60, text: "One" },
      { frame: 120, text: LABEL },
      { frame: 120, text: "0" },
      { frame: 120, text: NOTE },
    ].forEach(({ frame, text }) => {
      const ratio = _getContrast({ root: drawn.get(frame)!, text });
      assert.ok(ratio >= 3, `${accent}: ${text} at ${ratio}`);
    });
  });
});
