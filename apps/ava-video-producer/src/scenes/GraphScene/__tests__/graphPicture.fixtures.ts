/*
 * Reads the cards, lines, labels, packets and arrivals of one drawn graph.
 */
import {
  getOpacity,
  getStyle,
  getTextWidth,
} from "../../TiltedWindowScene/__tests__/windowFilm.fixtures";
import {
  getCanvasPoints,
  getInk,
  getMiddle,
  getNumber,
  getUnion,
  type Ink,
} from "./graphInk.fixtures";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { Point } from "../../layout/SceneGeometry";

/** How far the arrowhead reaches back from the end of its line, in strokes. */
const ARROW_REACH = 7;
/** Half the width of an arrowhead's back edge, in strokes. */
const ARROW_HALF_WIDTH = 4;

/** The parts of a drawing that are no line. */
const MOVING_PARTS = "[data-graph-packet], [data-graph-arrival]";

/** A packet as painted: its round part, and all of it with the tail. */
export type DrawnPacket = Readonly<{
  /** The edge and the place in its list. Undefined for a plain dot. */
  key: string | undefined;
  middle: Point;
  diameter: number;
  ink: Ink;
}>;

/** The two ends of an edge as painted. */
export type DrawnLine = Readonly<{ start: Point; end: Point }>;

function _isPainted(element: Element): boolean {
  return getOpacity(element) * _getAttributeOpacity(element) > 0;
}

/** Opacity from SVG attributes, which the style reader does not see. */
function _getAttributeOpacity(element: Element | null): number {
  return element
    ? Number(element.getAttribute("opacity") ?? 1) *
        _getAttributeOpacity(element.parentElement)
    : 1;
}

/** How opaque a mark is painted, styles and attributes together. */
export function getPaintedOpacity(element: Element): number {
  return getOpacity(element) * _getAttributeOpacity(element);
}

/** Every packet painted on a frame. */
export function getPackets(root: Element): DrawnPacket[] {
  const marked = Array.from(root.querySelectorAll("[data-graph-packet]"));
  // A plain dot is a bare circle of the drawing.
  const packets = marked.length
    ? marked
    : Array.from(root.querySelectorAll("svg circle"));
  return packets.filter(_isPainted).map((packet) => {
    const round =
      packet.querySelector("[data-graph-packet-body]") ??
      packet.querySelector("circle") ??
      packet;
    const body = getInk(round)!;
    return {
      key: packet.getAttribute("data-graph-packet") ?? undefined,
      middle: getMiddle(body),
      diameter: Math.min(body.right - body.left, body.bottom - body.top),
      ink: getInk(packet)!,
    };
  });
}

/** Every arrival shown on a frame, by edge and place in its list. */
export function getArrivals(
  root: Element,
): Map<string, Readonly<{ ink: Ink; opacity: number; element: Element }>> {
  return new Map(
    Array.from(root.querySelectorAll("[data-graph-arrival]"))
      .filter(_isPainted)
      .map((element) => {
        return [
          element.getAttribute("data-graph-arrival")!,
          {
            ink: getInk(element)!,
            opacity: getPaintedOpacity(element),
            element,
          },
        ] as const;
      }),
  );
}

function _toLength(value: string | undefined): number {
  return Number.parseFloat(value ?? "0");
}

/** The box of each card, by its label. */
export function getCards(root: Element): Map<string, Ink> {
  return new Map(
    Array.from(root.querySelectorAll("article")).map((card) => {
      const { left, top, width, height } = getStyle(card);
      return [
        card.getAttribute("aria-label")!,
        {
          left: _toLength(left),
          top: _toLength(top),
          right: _toLength(left) + _toLength(width),
          bottom: _toLength(top) + _toLength(height),
        },
      ] as const;
    }),
  );
}

/** Where the line of each edge runs, in the order the edges are listed. */
export function getLines(root: Element): DrawnLine[] {
  return Array.from(root.querySelectorAll("svg > g"))
    .filter((group) => {
      return (
        !group.matches(MOVING_PARTS) &&
        !group.querySelector(MOVING_PARTS) &&
        group.querySelector("path")
      );
    })
    .map((group) => {
      // The line comes first. Drawn by hand it still has its two ends.
      const numbers = group
        .querySelector("path")!
        .getAttribute("d")!
        .match(/-?[\d.]+(?:e-?\d+)?/g)!
        .map(Number);
      return {
        start: { x: numbers[0], y: numbers[1] },
        end: { x: numbers.at(-2)!, y: numbers.at(-1)! },
      };
    });
}

/** The box of each arrowhead that lies outside its card. */
export function getArrowheads(root: Element): Ink[] {
  return Array.from(root.querySelectorAll("path[marker-end]")).map((path) => {
    const [x1, y1, x2, y2] = path
      .getAttribute("d")!
      .match(/-?[\d.]+(?:e-?\d+)?/g)!
      .map(Number);
    const stroke = getNumber({ element: path, name: "stroke-width" });
    const length = Math.hypot(x2 - x1, y2 - y1);
    const [ux, uy] = [(x2 - x1) / length, (y2 - y1) / length];
    const back = {
      x: x2 - ux * ARROW_REACH * stroke,
      y: y2 - uy * ARROW_REACH * stroke,
    };
    const half = ARROW_HALF_WIDTH * stroke;
    return getUnion(
      [
        { x: x2, y: y2 },
        { x: back.x - uy * half, y: back.y + ux * half },
        { x: back.x + uy * half, y: back.y - ux * half },
      ].map(({ x, y }) => {
        return { left: x, right: x, top: y, bottom: y };
      }),
    );
  });
}

/** A label on a line: its pill and its words, as painted. */
export function getLabels({
  root,
  theme,
}: Readonly<{ root: Element; theme: ResolvedVideoTheme }>): Array<
  Readonly<{ text: string; pill: Ink; words: Ink; element: Element }>
> {
  const role = theme.semantic.text.stage.sceneBody;
  return Array.from(root.querySelectorAll("svg text")).map((element) => {
    const fontSize = Number.parseFloat(element.getAttribute("font-size")!);
    const text = element.textContent!;
    const width = getTextWidth({
      text,
      fontSize,
      // Letters stand apart only where the drawing says so.
      role: {
        ...role,
        letterSpacing: _toLength(getStyle(element)["letter-spacing"]),
      },
    });
    const [{ x, y }] = getCanvasPoints({ element, points: [{ x: 0, y: 0 }] });
    return {
      text,
      element,
      pill: getInk(element.parentElement!.querySelector("rect")!)!,
      words: {
        left: x - width / 2,
        right: x + width / 2,
        top: y - fontSize / 2,
        bottom: y + fontSize / 2,
      },
    };
  });
}

/** A drawn graph as text to compare, without the part of an ID that depends
 *  on the place in the tree. */
export function getGraphMarkup(root: Element): string {
  return root.innerHTML.replace(/arrow-[A-Za-z0-9_-]+/g, "arrow");
}
