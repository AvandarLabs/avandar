/*
 * Reads the boxes a graph paints from its markup: strokes included, and with
 * every shift and turn around a shape applied.
 */
import { getAncestors } from "../../TiltedWindowScene/__tests__/windowFilm.fixtures";
import type { Point } from "../../layout/SceneGeometry";

/** A box of paint on the canvas. */
export type Ink = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

/** A number written in an attribute, or 0 when it is left out. */
export function getNumber(
  options: Readonly<{ element: Element; name: string }>,
): number {
  return Number(options.element.getAttribute(options.name) ?? 0);
}

/** The smallest box around several boxes. */
export function getUnion(inks: readonly Ink[]): Ink {
  return {
    left: Math.min(
      ...inks.map(({ left }) => {
        return left;
      }),
    ),
    top: Math.min(
      ...inks.map(({ top }) => {
        return top;
      }),
    ),
    right: Math.max(
      ...inks.map(({ right }) => {
        return right;
      }),
    ),
    bottom: Math.max(
      ...inks.map(({ bottom }) => {
        return bottom;
      }),
    ),
  };
}

/** How far two boxes stand apart. Below 0 they overlap in x and in y. */
export function getGap({ a, b }: Readonly<{ a: Ink; b: Ink }>): number {
  return Math.max(
    b.left - a.right,
    a.left - b.right,
    b.top - a.bottom,
    a.top - b.bottom,
  );
}

function _applyTransform({
  points,
  transform,
}: Readonly<{ points: readonly Point[]; transform: string }>): Point[] {
  // An SVG transform list applies its last entry first.
  return [...transform.matchAll(/(translate|rotate)\(([^)]*)\)/g)]
    .reverse()
    .reduce<Point[]>(
      (moved, [, kind, values]) => {
        const [first, second = 0] = values.split(/[\s,]+/).map(Number);
        if (kind === "translate") {
          return moved.map(({ x, y }) => {
            return { x: x + first, y: y + second };
          });
        }
        const [cos, sin] = [Math.cos, Math.sin].map((turn) => {
          return turn((first * Math.PI) / 180);
        });
        return moved.map(({ x, y }) => {
          return { x: x * cos - y * sin, y: x * sin + y * cos };
        });
      },
      [...points],
    );
}

/** Points on the canvas, from points in the coordinates of an element. */
export function getCanvasPoints({
  element,
  points,
}: Readonly<{ element: Element; points: readonly Point[] }>): Point[] {
  return getAncestors(element).reduce<Point[]>(
    (moved, ancestor) => {
      return _applyTransform({
        points: moved,
        transform: ancestor.getAttribute("transform") ?? "",
      });
    },
    [...points],
  );
}

function _getShapePoints(shape: Element): Point[] {
  if (shape.tagName === "circle") {
    const [cx, cy, r] = ["cx", "cy", "r"].map((name) => {
      return getNumber({ element: shape, name });
    });
    // Close enough together that a turned circle keeps its size.
    return Array.from({ length: 72 }, (_, index) => {
      const angle = (index * Math.PI) / 36;
      return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
    });
  }
  if (shape.tagName === "line") {
    const [x1, y1, x2, y2] = ["x1", "y1", "x2", "y2"].map((name) => {
      return getNumber({ element: shape, name });
    });
    return [
      { x: x1, y: y1 },
      { x: x2, y: y2 },
    ];
  }
  if (shape.tagName === "rect") {
    const [x, y, width, height] = ["x", "y", "width", "height"].map((name) => {
      return getNumber({ element: shape, name });
    });
    return [
      { x, y },
      { x: x + width, y },
      { x, y: y + height },
      { x: x + width, y: y + height },
    ];
  }
  const numbers = (shape.getAttribute("d") ?? "")
    .match(/-?[\d.]+(?:e-?\d+)?/g)!
    .map(Number);
  return numbers.flatMap((x, index) => {
    return index % 2 === 0 ? [{ x, y: numbers[index + 1] }] : [];
  });
}

function _getShapeInk(shape: Element): Ink {
  const stroke = shape.getAttribute("stroke");
  const reach =
    stroke && stroke !== "none"
      ? Number(shape.getAttribute("stroke-width") ?? 1) / 2
      : 0;
  const points = getCanvasPoints({
    element: shape,
    points: _getShapePoints(shape),
  });
  return getUnion(
    points.map(({ x, y }) => {
      return {
        left: x - reach,
        top: y - reach,
        right: x + reach,
        bottom: y + reach,
      };
    }),
  );
}

/** The box an element paints, or undefined when it paints nothing. */
export function getInk(element: Element): Ink | undefined {
  const inks = [element, ...element.querySelectorAll("*")]
    .filter((shape) => {
      return ["circle", "line", "path", "rect"].includes(shape.tagName);
    })
    .map(_getShapeInk);
  return inks.length ? getUnion(inks) : undefined;
}

/** The middle of a box. */
export function getMiddle({ left, top, right, bottom }: Readonly<Ink>): Point {
  return { x: (left + right) / 2, y: (top + bottom) / 2 };
}
