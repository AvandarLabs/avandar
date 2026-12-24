/*
 * Reads where the browser would paint each window and each point of its
 * picture. Every place is worked out here from the drawn styles, not from the
 * scene's own helpers.
 */
import { prop } from "@avandar/utils";
import {
  findText,
  getAncestors,
  getStyle,
  getTextWidth,
  getTheme,
  makeSource,
} from "./windowFilm.fixtures";

/** A point of the canvas, in its own units. */
export type Point = Readonly<{ x: number; y: number }>;
/** An upright box of the canvas. */
export type Box = Readonly<{
  left: number;
  top: number;
  right: number;
  bottom: number;
}>;
/** The four corners of a drawn window, clockwise from the top left. */
export type Quad = readonly [Point, Point, Point, Point];

type Size = Readonly<{ width: number; height: number }>;

const CANVAS = { width: 1920, height: 1080 };

function _toNumber(length: string | undefined): number {
  return Number.parseFloat(length ?? "0");
}

function _turn({
  transform,
  point,
}: Readonly<{ transform: string; point: Point }>): Point {
  const read = (name: string): number => {
    const match = new RegExp(`${name}\\((-?[\\d.e-]+)`).exec(transform);
    return match ? Number(match[1]) : 0;
  };
  const radians = (name: string): number => {
    return (read(name) * Math.PI) / 180;
  };
  const [aroundX, aroundY, aroundZ] = ["rotateX", "rotateY", "rotateZ"].map(
    radians,
  );
  // A transform list applies from its last entry to its first.
  const spun = {
    x: point.x * Math.cos(aroundZ) - point.y * Math.sin(aroundZ),
    y: point.x * Math.sin(aroundZ) + point.y * Math.cos(aroundZ),
  };
  const tipped = {
    x: spun.x,
    y: spun.y * Math.cos(aroundX),
    z: spun.y * Math.sin(aroundX),
  };
  const turned = {
    x: tipped.x * Math.cos(aroundY) + tipped.z * Math.sin(aroundY),
    y: tipped.y,
    z: -tipped.x * Math.sin(aroundY) + tipped.z * Math.cos(aroundY),
  };
  const lens = read("perspective");
  const scale = lens / (lens - turned.z - read("translateZ"));
  return {
    x: (turned.x + read("translateX")) * scale,
    y: turned.y * scale,
  };
}

function _applyAncestors({
  element,
  point,
}: Readonly<{ element: Element; point: Point }>): Point {
  return getAncestors(element.parentElement!).reduce((moved, ancestor) => {
    const { transform = "", "transform-origin": origin } = getStyle(ancestor);
    const zoom = /^scale\(([\d.]+)\)$/.exec(transform);
    if (zoom) {
      const [x, y] = origin.split(" ").map(_toNumber);
      const scale = Number(zoom[1]);
      return {
        x: x + (moved.x - x) * scale,
        y: y + (moved.y - y) * scale,
      };
    }
    if (!transform.startsWith("perspective(")) {
      return moved;
    }
    const center = { x: CANVAS.width / 2, y: CANVAS.height / 2 };
    const turned = _turn({
      transform,
      point: { x: moved.x - center.x, y: moved.y - center.y },
    });
    return { x: turned.x + center.x, y: turned.y + center.y };
  }, point);
}

/** A window's box before its turn. */
export function getWindowRect(frame: Element): Size & Point {
  const { left, top, width, height } = getStyle(frame);
  return {
    x: _toNumber(left),
    y: _toNumber(top),
    width: _toNumber(width),
    height: _toNumber(height),
  };
}

/** Where a point of the window, from its top left corner, is painted. */
export function getPaintedPoint({
  window,
  point,
}: Readonly<{ window: Element; point: Point }>): Point {
  const rect = getWindowRect(window);
  const center = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  const turned = _turn({
    transform: getStyle(window).transform,
    point: { x: point.x - rect.width / 2, y: point.y - rect.height / 2 },
  });
  return _applyAncestors({
    element: window,
    point: { x: center.x + turned.x, y: center.y + turned.y },
  });
}

/** The corners of a window as painted. */
export function getQuad(window: Element): Quad {
  const { width, height } = getWindowRect(window);
  const [left, right] = [0, width].map((x) => {
    return [0, height].map((y) => {
      return getPaintedPoint({ window, point: { x, y } });
    });
  });
  return [left[0], right[0], right[1], left[1]];
}

/** The horizontal blur a window is painted with. */
export function getBlur(window: Element): number {
  const filter = window.previousElementSibling?.querySelector("feGaussianBlur");
  return getStyle(window).filter && filter
    ? _toNumber(filter.getAttribute("stdDeviation") ?? "0")
    : 0;
}

/** The titlebar's height inside a window. */
export function getTitlebarHeight(window: Element): number {
  const [first] = Array.from(window.children);
  return window.children.length > 1 ? _toNumber(getStyle(first).height) : 0;
}

/** The part of a window its picture is seen through. */
export function getContentSize(window: Element): Size {
  const { width, height } = getWindowRect(window);
  return { width, height: height - getTitlebarHeight(window) };
}

/** The offset of a positioned element from the window's content corner. */
function _getOffsetInContent({
  element,
  content,
}: Readonly<{ element: Element; content: Element }>): Point {
  return getAncestors(element)
    .slice(0, getAncestors(element).indexOf(content))
    .reduce(
      (offset, ancestor) => {
        const { left, top } = getStyle(ancestor);
        return { x: offset.x + _toNumber(left), y: offset.y + _toNumber(top) };
      },
      { x: 0, y: 0 },
    );
}

/**
 * The whole picture's box, from the content area's corner, as the browser lays
 * it out. The picture may reach past the content, which clips it.
 */
export function getPictureRect({
  window,
  aspect = 1.6,
}: Readonly<{ window: Element; aspect?: number }>): Size & Point {
  const picture = window.querySelector("img, video")!;
  const content = Array.from(window.children).at(-1)!;
  const area = getContentSize(window);
  const style = getStyle(picture);
  if (style.position === "absolute") {
    return {
      ..._getOffsetInContent({ element: picture, content }),
      width: _toNumber(style.width),
      height: _toNumber(style.height),
    };
  }
  if (style.height === "auto") {
    const height = area.width / aspect;
    const moved = /translateY\((-?[\d.]+)%\)/.exec(style.transform ?? "");
    return {
      x: 0,
      y: (Number(moved?.[1] ?? 0) / 100) * height,
      width: area.width,
      height,
    };
  }
  const pick = style["object-fit"] === "contain" ? Math.min : Math.max;
  const height = pick(area.height, area.width / aspect);
  const width = height * aspect;
  const [x, y] = style["object-position"].split(" ").map((share) => {
    return _toNumber(share) / 100;
  });
  return {
    x: (area.width - width) * x,
    y: (area.height - height) * y,
    width,
    height,
  };
}

/** Where a fraction of the picture lies in the content area. */
export function getPicturePoint({
  window,
  at,
}: Readonly<{ window: Element; at: Point }>): Point {
  const picture = getPictureRect({ window });
  return {
    x: picture.x + at.x * picture.width,
    y: picture.y + at.y * picture.height,
  };
}

/** Where a fraction of the picture is painted on the canvas. */
export function getPaintedPicturePoint({
  window,
  at,
}: Readonly<{ window: Element; at: Point }>): Point {
  const { x, y } = getPicturePoint({ window, at });
  return getPaintedPoint({
    window,
    point: { x, y: y + getTitlebarHeight(window) },
  });
}

/** Whether a fraction of the picture shows inside the content area. */
export function isInsideContent({
  window,
  at,
  clearance = 0,
}: Readonly<{ window: Element; at: Point; clearance?: number }>): boolean {
  const area = getContentSize(window);
  const { x, y } = getPicturePoint({ window, at });
  return (
    x >= clearance &&
    y >= clearance &&
    x <= area.width - clearance &&
    y <= area.height - clearance
  );
}

/** The upright box around a painted window. */
export function getBoundsFromQuad(quad: Quad): Box {
  const xs = quad.map(prop("x"));
  const ys = quad.map(prop("y"));
  return {
    left: Math.min(...xs),
    top: Math.min(...ys),
    right: Math.max(...xs),
    bottom: Math.max(...ys),
  };
}

/** How far a point lies on the inner side of an edge, in square units. */
function _getReach({
  point,
  from,
  to,
}: Readonly<{ point: Point; from: Point; to: Point }>): number {
  return (
    (to.x - from.x) * (point.y - from.y) - (to.y - from.y) * (point.x - from.x)
  );
}

/** The outline of a shape cut off along one edge. */
function _cutAlongEdge({
  shape,
  from,
  to,
}: Readonly<{ shape: readonly Point[]; from: Point; to: Point }>): Point[] {
  return shape.flatMap((point, index) => {
    const neighbor = shape[(index + 1) % shape.length];
    const reach = _getReach({ point, from, to });
    const neighborReach = _getReach({ point: neighbor, from, to });
    const share = reach / (reach - neighborReach);
    return [
      ...(reach >= 0 ? [point] : []),
      ...(reach >= 0 === neighborReach >= 0
        ? []
        : [
            {
              x: point.x + (neighbor.x - point.x) * share,
              y: point.y + (neighbor.y - point.y) * share,
            },
          ]),
    ];
  });
}

/** The area two convex quads share, by clipping one with the other. */
export function getSharedArea({
  first,
  second,
}: Readonly<{ first: readonly Point[]; second: readonly Point[] }>): number {
  const shared = second.reduce<readonly Point[]>((shape, from, index) => {
    return _cutAlongEdge({
      shape,
      from,
      to: second[(index + 1) % second.length],
    });
  }, first);
  return Math.abs(
    shared.reduce((area, point, index) => {
      const neighbor = shared[(index + 1) % shared.length];
      return area + (point.x * neighbor.y - neighbor.x * point.y) / 2;
    }, 0),
  );
}

/** The corners of an upright box, clockwise. */
export function getCornersFromBox(box: Box): Quad {
  return [
    { x: box.left, y: box.top },
    { x: box.right, y: box.top },
    { x: box.right, y: box.bottom },
    { x: box.left, y: box.bottom },
  ];
}

/** The ink of one line in Classic: one em high around its row's middle. */
export function getRowInk({
  root,
  text,
}: Readonly<{ root: Element; text: string }>): Box {
  const {
    left,
    top,
    height,
    "font-size": size,
  } = getStyle(findText({ root, text })!);
  const [x, y, row, fontSize] = [left, top, height, size].map(_toNumber);
  const width = getTextWidth({
    text,
    fontSize,
    role: getTheme(makeSource()).semantic.text.stage.windowHeadline,
  });
  const middle = y + row / 2;
  return {
    left: x,
    right: x + width,
    top: middle - fontSize / 2,
    bottom: middle + fontSize / 2,
  };
}
