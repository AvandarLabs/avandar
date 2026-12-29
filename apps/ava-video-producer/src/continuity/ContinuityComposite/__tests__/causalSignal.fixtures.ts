import study from "../../../../storyboards/explainers/study-causal-signal.json";
/*
 * Draws film frames of the causal signal study and reads its parts on them, in
 * stage pixels: the keyed rows, the sum's card, its port, the line from the
 * control, and the tile with the total.
 */
import { getDrawnStockPaintFromMarkup } from "../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  CONTROLS,
  drawHandoff,
  type Handoff,
  type HandoffFrame,
  makeHandoff,
  type Rect,
} from "./focusHandoff.fixtures";

type Point = { x: number; y: number };
type Shown = Rect & Readonly<{ opacity: number }>;
/** A card with a picture, and the words its crop shows. */
type ShownPicture = Shown &
  Readonly<{ element: Element; words: readonly string[] }>;
/** The line from the control, as it is painted. */
export type ShownLine = {
  /** Its points from the control on. The last one is its tip. */
  points: readonly Point[];
  tip: Point;
  opacity: number;
  /** The widest stroke it is painted with, its ground included. */
  strokeWidth: number;
  dash: string;
  /** The corners of its arrowhead. */
  head: readonly Point[];
};
/** What one film frame of the study shows beside the interface. */
export type SignalFrame = {
  frame: number;
  drawn: HandoffFrame;
  rows?: ShownPicture;
  sum?: ShownPicture;
  port?: Rect;
  line?: ShownLine;
  tile?: Shown & Readonly<{ element: Element; text: string }>;
};

/** Where the study's parts stand on the stage. */
export const PLACES = {
  rows: { x: 471, y: 598, width: 884, height: 178 },
  sum: { x: 477, y: 542, width: 688, height: 234 },
  port: { x: 465, y: 660, width: 24, height: 24 },
  tile: { x: 1189, y: 624, width: 382, height: 96 },
} as const satisfies Record<string, Readonly<Rect>>;
/** The control that takes Sum with its question above, from drawn frames. */
export const RULE: Readonly<Rect> = CONTROLS.rule;
/** The rule's open menu, from drawn frames. */
export const MENU: Readonly<Rect> = { x: 502, y: 349, width: 822, height: 230 };
/** Everything of the interface and the film a part may not touch. */
export const OBSTACLES: Readonly<Record<string, Readonly<Rect>>> = {
  ...CONTROLS,
  titleBadge: { x: 1331, y: 784, width: 237, height: 40 },
};

/** Parses the causal signal study after an optional change of its beat. */
export function makeSignalStudy(
  options: Omit<
    NonNullable<Parameters<typeof makeHandoff>[0]>,
    "storyboard"
  > = {},
): Handoff {
  return makeHandoff({ ...options, storyboard: study });
}

/** The points of a path that is made of straight or curved pieces. */
function _readPoints(d: string): Point[] {
  const numbers = d.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g)!.map(Number);
  return Array.from({ length: numbers.length / 2 }, (_, index) => {
    return { x: numbers[2 * index], y: numbers[2 * index + 1] };
  });
}

function _readLine(root: ParentNode): ShownLine | undefined {
  const svg = root.querySelector<SVGElement>(".signalLine, .connectorLine");
  if (!svg) {
    return undefined;
  }
  const paths = Array.from(svg.querySelectorAll("path")).filter((path) => {
    return !path.closest("[data-arrowhead]");
  });
  const points = _readPoints(paths.at(-1)!.getAttribute("d")!);
  const widths = paths.map((path) => {
    return Number(path.getAttribute("stroke-width"));
  });
  const arrow = svg.querySelector("[data-arrowhead] path");
  const head = arrow ? _readPoints(arrow.getAttribute("d")!) : [];
  return {
    points: [...points, ...head.slice(0, 1)],
    tip: head[0] ?? points.at(-1)!,
    opacity: Number(svg.style.opacity || 1),
    strokeWidth: Math.max(...widths),
    dash: paths.at(-1)!.getAttribute("stroke-dasharray") ?? "",
    head,
  };
}

/** The words a picture shows inside its crop, in any theme's type. */
function _listShownWords(picture: Element): string[] {
  const crop = picture.querySelector("svg[viewBox]");
  if (!crop) {
    return [];
  }
  const [x, y, width, height] = crop
    .getAttribute("viewBox")!
    .split(" ")
    .map(Number);
  const { texts } = getDrawnStockPaintFromMarkup(
    crop.querySelector("svg")!.outerHTML,
  );
  return texts
    .filter(({ left, right, top, bottom }) => {
      const middle = { x: (left + right) / 2, y: (top + bottom) / 2 };
      return getDistance(middle, { x, y, width, height }) === 0;
    })
    .map(({ label }) => {
      return label;
    });
}

function _readRect(element: Element): Shown {
  const { left, top, width, height, opacity } = (element as HTMLElement).style;
  return {
    x: Number.parseFloat(left),
    y: Number.parseFloat(top),
    width: Number.parseFloat(width),
    height: Number.parseFloat(height),
    opacity: Number(opacity || 1),
  };
}

function _readFrame({
  frame,
  drawn,
}: Readonly<{ frame: number; drawn: HandoffFrame }>): SignalFrame {
  const pictures = drawn.pictures.flatMap((picture) => {
    const { element } = picture;
    if (element.querySelector("[data-result-tile]")) {
      return [];
    }
    const words = _listShownWords(element);
    const preset = element.outerHTML.includes("Sum adds") ? "sum" : "rows";
    return [{ ...picture, words, preset }];
  });
  const mark = drawn.root.querySelector("[data-result-tile]");
  const tile = mark?.closest(".stillDiagram") ?? undefined;
  const port = drawn.root.querySelector("[data-signal-port]");
  const card = port?.closest(".stillDiagram");
  return {
    frame,
    drawn,
    rows: pictures.find(({ preset }) => {
      return preset === "rows";
    }),
    sum: pictures.find(({ preset }) => {
      return preset === "sum";
    }),
    line: _readLine(drawn.root),
    tile: tile && {
      ..._readRect(tile),
      element: tile,
      text: mark!.textContent!.replace(/\s+/g, " ").trim(),
    },
    port:
      port && card
        ? {
            ..._readRect(port),
            x: _readRect(port).x + _readRect(card).x,
            y: _readRect(port).y + _readRect(card).y,
          }
        : undefined,
  };
}

/** Draws film frames of the study. */
export function drawSignal({
  handoff,
  frames,
}: Parameters<typeof drawHandoff>[0]): SignalFrame[] {
  return drawHandoff({ handoff, frames }).map((drawn, index) => {
    return _readFrame({ frame: frames[index], drawn });
  });
}

/** How far a point is from a rectangle, 0 inside it. */
export function getDistance(
  point: Readonly<Point>,
  rect: Readonly<Rect>,
): number {
  return Math.hypot(
    Math.max(rect.x - point.x, 0, point.x - rect.x - rect.width),
    Math.max(rect.y - point.y, 0, point.y - rect.y - rect.height),
  );
}

/** How far a point is from the nearest piece of a line. */
export function getDistanceToLine(
  point: Readonly<Point>,
  line: readonly Point[],
): number {
  return Math.min(
    ...line.slice(1).map((to, index) => {
      const from = line[index];
      const [dx, dy] = [to.x - from.x, to.y - from.y];
      const share =
        ((point.x - from.x) * dx + (point.y - from.y) * dy) /
        (dx * dx + dy * dy || 1);
      const t = Math.min(1, Math.max(0, share));
      return Math.hypot(point.x - from.x - t * dx, point.y - from.y - t * dy);
    }),
  );
}

/** How long a line is. */
export function getLength(line: readonly Point[]): number {
  return line.slice(1).reduce((sum, { x, y }, index) => {
    return sum + Math.hypot(x - line[index].x, y - line[index].y);
  }, 0);
}

/** The boxes a line paints: each of its pieces, and its arrowhead. */
export function listLineBoxes({
  points,
  head,
  strokeWidth,
}: Readonly<ShownLine>): Rect[] {
  const reach = strokeWidth / 2;
  const pieces = points.slice(1).map((point, index) => {
    return [points[index], point];
  });
  return [...pieces, ...(head.length ? [head] : [])].map((corners) => {
    const [left, right] = [Math.min, Math.max].map((pick) => {
      return pick(
        ...corners.map(({ x }) => {
          return x;
        }),
      );
    });
    const [top, bottom] = [Math.min, Math.max].map((pick) => {
      return pick(
        ...corners.map(({ y }) => {
          return y;
        }),
      );
    });
    return {
      x: left - reach,
      y: top - reach,
      width: right - left + 2 * reach,
      height: bottom - top + 2 * reach,
    };
  });
}
