import { SvgFrames } from "../../../../../tests/helpers/SvgPaintAssertions/SvgFrames";
import {
  getWordsFromMarkup,
  type Word,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { getSegmentsFromPath } from "../../PrivateCaseConversation/__tests__/getSegmentsFromPath";

type Point = Readonly<{ x: number; y: number }>;
type Stroke = { from: Point; to: Point; reach: number };

/** How closely a slanted line is followed. */
const STEP = 1;

function _getStrokesFromTag(tag: string): Stroke[] {
  const attributes = SvgFrames.getSvgAttributes(tag);
  if ((attributes.stroke ?? "none") === "none") {
    return [];
  }
  const reach = Number(attributes["stroke-width"] ?? 1) / 2;
  const { x1, y1, x2, y2, d } = attributes;
  // Classic paints a line with a dash offset of its whole length nowhere.
  const isHidden = attributes["stroke-dashoffset"] === "1";
  const path = d ?? (x1 ? `M${x1} ${y1} L${x2} ${y2}` : undefined);
  return path === undefined || isHidden
    ? []
    : getSegmentsFromPath(path).map(({ points }) => {
        return { from: points[0], to: points[points.length - 1], reach };
      });
}

function _isStruck({
  word,
  stroke: { from, to, reach },
}: Readonly<{ word: Word; stroke: Stroke }>): boolean {
  const numSteps = Math.max(
    1,
    Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / STEP),
  );
  return Array.from({ length: numSteps + 1 }, (_, step) => {
    const share = step / numSteps;
    return {
      x: from.x + share * (to.x - from.x),
      y: from.y + share * (to.y - from.y),
    };
  }).some(({ x, y }) => {
    const across = Math.max(word.left - x, x - word.right, 0);
    const down = Math.max(word.top - y, y - word.bottom, 0);
    return Math.hypot(across, down) < reach;
  });
}

/**
 * Every text of a frame that a line runs through, slanted lines included.
 * `listWordClashes` takes a slanted line for an area that words may stand on,
 * so use both for a graphic with a drawn line, such as a route or a chart.
 */
export function listLineStrikes(markup: string): string[] {
  const strokes = [...markup.matchAll(/<(?:path|line)\b[^>]*>/g)].flatMap(
    ([tag]) => {
      return _getStrokesFromTag(tag);
    },
  );
  return getWordsFromMarkup(markup).flatMap((word) => {
    const struck = strokes.filter((stroke) => {
      return _isStruck({ word, stroke });
    });
    return struck.map(({ from, to }) => {
      return `"${word.label}" at ${word.left.toFixed(0)} ${word.top.toFixed(0)} is struck by ${[from.x, from.y, to.x, to.y].map(Math.round).join(" ")}`;
    });
  });
}
