import { isDefined } from "@avandar/utils";
import { SvgFrames } from "../../../../../tests/helpers/SvgPaintAssertions/SvgFrames";
import { getSegmentsFromPath } from "../../PrivateCaseConversation/__tests__/getSegmentsFromPath";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

type Point = { x: number; y: number };

/** A short straight stretch of a painted line. */
export type LinePiece = {
  from: Point;
  to: Point;
  /** Half of the painted width. */
  reach: number;
};

/** How many straight pieces stand for one curve. */
const PIECES_PER_CURVE = 16;

/** The markup of each group with a `data-*` name, up to its own end. */
function _getGroups({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): string[] {
  return [...markup.matchAll(new RegExp(`<g ${name}=`, "g"))].map((group) => {
    const rest = markup.slice(group.index);
    const depths = [...rest.matchAll(/<(\/?)g\b/g)].reduce<
      Array<{ index: number; depth: number }>
    >((found, { index, 1: closing }) => {
      const depth = (found.at(-1)?.depth ?? 0) + (closing ? -1 : 1);
      found.push({ index, depth });
      return found;
    }, []);
    const end = depths.find(({ depth }) => {
      return depth === 0;
    });
    return rest.slice(0, end?.index);
  });
}

/** The point of a line or curve after a share of it. */
function _getPointOnCurve({
  points,
  share,
}: Readonly<{ points: readonly Point[]; share: number }>): Point {
  if (points.length === 1) {
    return points[0];
  }
  const closer = points.slice(1).map(({ x, y }, index) => {
    const { x: fromX, y: fromY } = points[index];
    return {
      x: fromX + share * (x - fromX),
      y: fromY + share * (y - fromY),
    };
  });
  return _getPointOnCurve({ points: closer, share });
}

function _getPiecesFromPath({
  d,
  reach,
}: Readonly<{ d: string; reach: number }>): LinePiece[] {
  return getSegmentsFromPath(d).flatMap(({ points, isStraight }) => {
    const numPieces = isStraight ? 1 : PIECES_PER_CURVE;
    return Array.from({ length: numPieces }, (_, index) => {
      const [from, to] = [index, index + 1].map((end) => {
        return _getPointOnCurve({ points, share: end / numPieces });
      });
      return { from, to, reach };
    });
  });
}

/**
 * The painted lines of the groups with one of these `data-*` names, as they
 * run: around corners and slanted, where a box would take in what is beside
 * them. The groups may not be moved or scaled.
 */
export function getLinePiecesFromMarkup({
  markup,
  names,
}: Readonly<{ markup: string; names: readonly string[] }>): LinePiece[] {
  return names.flatMap((name) => {
    return _getGroups({ markup, name }).flatMap((group) => {
      return (group.match(/<path[^>]*>/g) ?? []).flatMap((tag) => {
        const { d, ...paint } = SvgFrames.getSvgAttributes(tag);
        const width = paint["stroke-width"];
        return isDefined(width) && paint.stroke !== "none"
          ? _getPiecesFromPath({ d, reach: Number(width) / 2 })
          : [];
      });
    });
  });
}

/** Which shares of a way are between two bounds, from the first to the last. */
function _getShares({
  from,
  to,
  least,
  most,
}: Readonly<{ from: number; to: number; least: number; most: number }>): [
  number,
  number,
] {
  if (from === to) {
    return from > least && from < most ? [0, 1] : [1, 0];
  }
  const [one, other] = [least, most].map((bound) => {
    return (bound - from) / (to - from);
  });
  return [Math.min(one, other), Math.max(one, other)];
}

/** Whether a painted line runs through a box. */
export function isLineThroughBox({
  piece: { from, to, reach },
  box,
}: Readonly<{ piece: LinePiece; box: Readonly<Box> }>): boolean {
  const across = _getShares({
    ...{ from: from.x, to: to.x },
    ...{ least: box.left - reach, most: box.right + reach },
  });
  const down = _getShares({
    ...{ from: from.y, to: to.y },
    ...{ least: box.top - reach, most: box.bottom + reach },
  });
  const first = Math.max(0, across[0], down[0]);
  const last = Math.min(1, across[1], down[1]);
  return first < last;
}
