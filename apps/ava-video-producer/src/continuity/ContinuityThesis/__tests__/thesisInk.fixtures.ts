/*
 * Measures the words and lines of a drawn statement in stage pixels, from the
 * metrics of its face and the generator that draws its lines.
 */
import assert from "node:assert/strict";
import rough from "roughjs";
import { getTextRunFromText } from "../../../textMetrics/getTextRunFromText";
import { getTextStyleFromTypeStyle } from "../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { getStyleNumber } from "./thesisStudy.fixtures";
import type {
  DrawnStatement,
  MarkSettings,
  ThesisScene,
} from "./thesisStudy.fixtures";

/** What painted something, in stage pixels. */
export type Ink = Readonly<{
  name: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
}>;
/** One row of words, as it stands on the stage. */
export type Row = Readonly<{
  name: string;
  text: string;
  fontSize: number;
  /** Where the letters stand, below the top of the stage. */
  baseline: number;
  ink: Ink;
  mark?: MarkSettings;
  /** The box a mark is drawn under. */
  box: Readonly<{ left: number; top: number; width: number; height: number }>;
}>;

/** A curated face that draws like each of the others. */
const MEASURED_FONTS = {
  figtree: "figtreeStudio",
  arial: "inter",
  courier: "jetbrainsMono",
  systemMono: "jetbrainsMono",
} as const;

type MeasureOptions = {
  scene: ThesisScene;
  role: "thesis" | "thesisEmphasis" | "heading" | "subtitle";
  text: string;
  fontSize: number;
  tracking: number;
};

/** Measures words in a face like the one that draws them, spacing included. */
function _measure({
  scene: { theme },
  role,
  text,
  fontSize,
  tracking,
}: Readonly<MeasureOptions>) {
  const type = theme.semantic.text.stage[role];
  const fontId =
    MEASURED_FONTS[type.fontId as keyof typeof MEASURED_FONTS] ?? type.fontId;
  const style = getTextStyleFromTypeStyle({
    role: {
      ...type,
      fontId,
      letterSpacing: tracking / fontSize,
      textTransform: "none",
    },
    sizePx: fontSize,
    defaultLineHeight: 1.2,
  });
  assert.ok(style.ok && style.value.profile === "generic");
  const { font } = style.value;
  // A character the face does not record counts as wide as a wide letter.
  const measurable = Array.from(text, (character) => {
    return font.glyphs[character.codePointAt(0)!] ? character : "W";
  }).join("");
  const run = getTextRunFromText({ text: measurable, style: style.value });
  assert.ok(run.ok, JSON.stringify(run));
  return run.value;
}

/** The box of a row, and the baseline and size its letters stand at. */
function _readPlace(element: Element) {
  const [left, top, height, fontSize] = [
    "left",
    "top",
    "line-height",
    "font-size",
  ].map((name) => {
    const value = getStyleNumber({ element, name });
    assert.ok(value !== undefined, `a row has no ${name}`);
    return value;
  });
  return { left, top, height, fontSize };
}

/** Every row of a statement where the stage draws it. */
export function readRows({
  scene,
  statement: { rows },
  leads,
}: Readonly<{
  scene: ThesisScene;
  statement: DrawnStatement;
  leads: boolean;
}>): Row[] {
  return rows.map((element) => {
    const name = element.getAttribute("data-thesis-row")!;
    const isTakeaway = name.startsWith("emphasis");
    const mark = element.querySelector("[data-mark]");
    const text = element.textContent!;
    const { left, top, height, fontSize } = _readPlace(element);
    const run = _measure({
      scene,
      role: isTakeaway === leads ? "thesis" : "thesisEmphasis",
      text,
      fontSize,
      tracking: getStyleNumber({ element, name: "letter-spacing" }) ?? 0,
    });
    // A browser centers a face's own height in the line.
    const baseline = top + (height + run.ascender - run.descender) / 2;
    const { xMin, xMax, yMin, yMax } = run.inkBounds ?? run.bounds;
    return {
      name,
      text,
      fontSize,
      baseline,
      box: { left, top, width: run.advance, height },
      ink: {
        name,
        left: left + xMin,
        right: left + xMax,
        top: baseline + yMin,
        bottom: baseline + yMax,
      },
      mark: mark ? JSON.parse(mark.getAttribute("data-mark")!) : undefined,
    };
  });
}

/**
 * The line under a row, as the library draws it when it is finished: the same
 * generator, given the same settings, with half the stroke around its path.
 */
export function getMarkInk({ name, mark, box }: Row): Ink & { end: number } {
  assert.ok(mark, `${name} has no line`);
  const y = box.top + box.height + (mark.padding?.top ?? 0);
  const drawable = rough
    .generator()
    .line(box.left, y, box.left + box.width, y, {
      maxRandomnessOffset: mark.maxRandomnessOffset ?? 5,
      roughness: mark.roughness,
      bowing: 1,
      seed: mark.seed,
      disableMultiStroke: true,
    });
  const points = drawable.sets.flatMap(({ ops }) => {
    return _getCurvePoints(ops);
  });
  const half = mark.strokeWidth / 2;
  const [xs, ys] = [0, 1].map((axis) => {
    return points.map((point) => {
      return point[axis];
    });
  });
  return {
    name: `${name} line`,
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys) - half,
    bottom: Math.max(...ys) + half,
    end: xs[xs.length - 1],
  };
}

/** Points along a path of moves and curves. */
function _getCurvePoints(
  ops: ReadonlyArray<Readonly<{ op: string; data: readonly number[] }>>,
): number[][] {
  return ops.reduce<number[][]>((points, { op, data }) => {
    if (op !== "bcurveTo") {
      return [...points, [data[0], data[1]]];
    }
    const [x, y] = points[points.length - 1];
    const curve = Array.from({ length: 33 }, (_, step) => {
      const [t, rest] = [step / 32, 1 - step / 32];
      return [0, 1].map((axis) => {
        return (
          rest ** 3 * [x, y][axis] +
          3 * rest ** 2 * t * data[axis] +
          3 * rest * t ** 2 * data[2 + axis] +
          t ** 3 * data[4 + axis]
        );
      });
    });
    return [...points, ...curve];
  }, []);
}

/** The drawn sizes of a statement's title and subtitle. */
export function readHeadingSizes({
  scene,
  statement: { root },
}: Readonly<{ scene: ThesisScene; statement: DrawnStatement }>): number[] {
  const { heading, subtitle } = scene.theme.semantic.text.stage;
  return [
    { element: root.querySelector("h1"), type: heading },
    { element: root.querySelector("p"), type: subtitle },
  ].map(({ element, type }) => {
    return getStyleNumber({ element, name: "font-size" }) ?? type.fontSize;
  });
}

/** How high a title or a subtitle is, and how far down it paints. */
function _readHeadingHeight({
  scene,
  element,
  role,
}: Readonly<{
  scene: ThesisScene;
  element: Element;
  role: "heading" | "subtitle";
}>): { height: number; painted: number } {
  const { layout, text } = scene.theme.semantic;
  const type = text.stage[role];
  const fontSize =
    getStyleNumber({ element, name: "font-size" }) ?? type.fontSize;
  const tracking =
    getStyleNumber({ element, name: "letter-spacing" }) ??
    type.letterSpacing ??
    0;
  const measure = (words: string) => {
    return _measure({
      scene,
      role,
      text: words,
      fontSize,
      tracking: tracking * fontSize,
    });
  };
  const numRows = _countRows({
    width: 1600 - 2 * Number(layout.stage.headingInset.x),
    text: element.textContent!,
    measure: (words) => {
      return measure(words).advance;
    },
  });
  const lineHeight = fontSize * (type.lineHeight ?? 1.2);
  const { ascender, descender, inkBounds } = measure("gjpqy");
  const baseline = (lineHeight + ascender - descender) / 2;
  return {
    height: numRows * lineHeight,
    painted: (numRows - 1) * lineHeight + baseline + inkBounds!.yMax,
  };
}

/**
 * The area the title and subtitle paint, down to the letters that hang low in
 * the last row. It is counted in rows that are at least as full as the
 * browser's.
 */
export function getHeadingInk({
  scene,
  statement: { root },
}: Readonly<{ scene: ThesisScene; statement: DrawnStatement }>): Ink {
  const { x, top } = scene.theme.semantic.layout.stage.headingInset;
  const [element, below] = [
    root.querySelector("h1")!,
    root.querySelector("p")!,
  ];
  const title = _readHeadingHeight({ scene, element, role: "heading" });
  const subtitle = _readHeadingHeight({
    scene,
    element: below,
    role: "subtitle",
  });
  const gap =
    getStyleNumber({ element: below, name: "margin-top" }) ??
    scene.theme.components.Subtitle.gap;
  return {
    name: "title",
    left: Number(x),
    right: 1600 - Number(x),
    top: Number(top),
    bottom: Number(top) + title.height + gap + subtitle.painted,
  };
}

/** Rows of whole words, or of letters for a word wider than a row. */
function _countRows({
  text,
  width,
  measure,
}: Readonly<{
  text: string;
  width: number;
  measure: (text: string) => number;
}>): number {
  return text.split(" ").reduce(
    ({ rows, row }, word) => {
      const longer = row ? `${row} ${word}` : word;
      if (measure(longer) <= width) {
        return { rows, row: longer };
      }
      const extra = Math.ceil(measure(word) / width) - 1;
      return { rows: rows + (row ? 1 : 0) + extra, row: word };
    },
    { rows: 1, row: "" },
  ).rows;
}

/** How far two painted areas lie over each other, on both axes. */
export function getOverlap({
  one,
  other,
}: Readonly<{ one: Ink; other: Ink }>): { x: number; y: number } {
  return {
    x: Math.min(one.right, other.right) - Math.max(one.left, other.left),
    y: Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top),
  };
}
