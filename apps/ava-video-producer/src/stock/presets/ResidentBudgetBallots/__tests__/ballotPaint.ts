import assert from "node:assert/strict";
import { isDefined } from "@avandar/utils";
import { SvgTextEnvelopes } from "../../../../../tests/helpers/SvgPaintAssertions/SvgTextEnvelopes";
import type { DrawnText } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";

/** An axis-aligned box in canvas units. */
export type Box = { left: number; top: number; right: number; bottom: number };

type Markers = Readonly<Record<string, string>>;

/** One painted shape with the markers of the groups around it. */
export type PaintedShape = {
  tag: string;
  /** The shape itself, without its stroke or clip. */
  shape: Box;
  /** Everything it inks: stroke included, clipped parts left out. */
  ink: Box | undefined;
  markers: Markers;
  attributes: Markers;
  order: number;
};

/** One painted text element with the markers of the groups around it. */
export type PaintedText = DrawnText & { markers: Markers };

/** Everything one drawn frame paints, in paint order. */
export type BallotPaint = {
  shapes: PaintedShape[];
  texts: PaintedText[];
};

type GroupState = {
  tag: string;
  x: number;
  y: number;
  scale: number;
  opacity: number;
  strokeWidth: number;
  stroke: string;
  fill: string;
  clip: Box | undefined;
  markers: Record<string, string>;
};

type Point = { x: number; y: number };

const ROOT: GroupState = {
  tag: "root",
  x: 0,
  y: 0,
  scale: 1,
  opacity: 1,
  strokeWidth: 1,
  stroke: "none",
  fill: "black",
  clip: undefined,
  markers: {},
};

function _getAttributes(token: string): Record<string, string> {
  return Object.fromEntries(
    Array.from(token.matchAll(/([\w:-]+)="([^"]*)"/g), ([, name, value]) => {
      return [name, value];
    }),
  );
}

function _getBoxFromPoints(points: readonly Point[]): Box {
  const xs = points.map(({ x }) => {
    return x;
  });
  const ys = points.map(({ y }) => {
    return y;
  });
  return {
    left: Math.min(...xs),
    top: Math.min(...ys),
    right: Math.max(...xs),
    bottom: Math.max(...ys),
  };
}

/** The area two boxes share, or undefined when they share none. */
export function getSharedBox(first: Box, second: Box): Box | undefined {
  const shared = {
    left: Math.max(first.left, second.left),
    top: Math.max(first.top, second.top),
    right: Math.min(first.right, second.right),
    bottom: Math.min(first.bottom, second.bottom),
  };
  return shared.left + 1e-6 < shared.right && shared.top + 1e-6 < shared.bottom
    ? shared
    : undefined;
}

/** Points that bound a path, with a curve's controls standing for the curve. */
function _getPathPoints(d: string): Point[] {
  return Array.from(d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)).reduce<Point[]>(
    (points, [, command, body]) => {
      const values = (body.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(Number);
      const pen = points.at(-1) ?? { x: 0, y: 0 };
      const isRelative = command === command.toLowerCase();
      const from = isRelative ? pen : { x: 0, y: 0 };
      assert.match(command, /[MLHVCQZlhvz]/, `Unsupported path ${command}`);
      if (command.toUpperCase() === "Z") {
        return points;
      }
      if (command.toUpperCase() === "H") {
        return [...points, { x: from.x + values[0], y: pen.y }];
      }
      if (command.toUpperCase() === "V") {
        return [...points, { x: pen.x, y: from.y + values[0] }];
      }
      return values.reduce<Point[]>((all, value, index) => {
        const start = isRelative ? (all.at(-1) ?? pen) : from;
        return index % 2 === 0
          ? [...all, { x: start.x + value, y: start.y + values[index + 1] }]
          : all;
      }, points);
    },
    [],
  );
}

function _getLocalBox({
  tag,
  attributes,
}: Readonly<{ tag: string; attributes: Markers }>): Box {
  const get = (name: string) => {
    return Number(attributes[name] ?? 0);
  };
  if (tag === "rect") {
    return {
      left: get("x"),
      top: get("y"),
      right: get("x") + get("width"),
      bottom: get("y") + get("height"),
    };
  }
  if (tag === "circle") {
    return {
      left: get("cx") - get("r"),
      top: get("cy") - get("r"),
      right: get("cx") + get("r"),
      bottom: get("cy") + get("r"),
    };
  }
  return _getBoxFromPoints(_getPathPoints(attributes.d ?? ""));
}

function _getChildState({
  parent,
  tag,
  attributes,
  clips,
}: Readonly<{
  parent: GroupState;
  tag: string;
  attributes: Record<string, string>;
  clips: ReadonlyMap<string, Box>;
}>): GroupState {
  const { transform = "" } = attributes;
  const [, x = "0", y = "0"] =
    transform.match(/translate\(([^ ,)]+)[ ,]+([^)]+)\)/) ?? [];
  const [, scale = "1"] = transform.match(/scale\(([^ ,)]+)\)/) ?? [];
  const clipId = attributes["clip-path"]?.match(/^url\(#(.*)\)$/)?.[1];
  assert.ok(!clipId || clips.has(clipId), `${clipId} names no clip`);
  const clip = clipId ? clips.get(clipId) : undefined;
  return {
    tag,
    x: parent.x + parent.scale * Number(x),
    y: parent.y + parent.scale * Number(y),
    scale: parent.scale * Number(scale),
    opacity: parent.opacity * Number(attributes.opacity ?? 1),
    strokeWidth: Number(attributes["stroke-width"] ?? parent.strokeWidth),
    stroke: attributes.stroke ?? parent.stroke,
    fill: attributes.fill ?? parent.fill,
    clip:
      clip && parent.clip
        ? (getSharedBox(clip, parent.clip) ?? { ...clip, right: clip.left })
        : (clip ?? parent.clip),
    markers: {
      ...parent.markers,
      ...Object.fromEntries(
        Object.entries(attributes).filter(([name]) => {
          return name.startsWith("data-");
        }),
      ),
    },
  };
}

function _getShape({
  state,
  attributes,
  order,
}: Readonly<{
  state: GroupState;
  attributes: Record<string, string>;
  order: number;
}>): PaintedShape {
  const local = _getLocalBox({ tag: state.tag, attributes });
  const shape = {
    left: state.x + state.scale * local.left,
    top: state.y + state.scale * local.top,
    right: state.x + state.scale * local.right,
    bottom: state.y + state.scale * local.bottom,
  };
  const reach =
    state.stroke === "none" ? 0 : (state.scale * state.strokeWidth) / 2;
  const ink = {
    left: shape.left - reach,
    top: shape.top - reach,
    right: shape.right + reach,
    bottom: shape.bottom + reach,
  };
  const isPainted =
    state.opacity > 0 && (state.stroke !== "none" || state.fill !== "none");
  return {
    tag: state.tag,
    shape,
    ink: !isPainted
      ? undefined
      : state.clip
        ? getSharedBox(ink, state.clip)
        : ink,
    markers: state.markers,
    attributes,
    order,
  };
}

function _getClips(markup: string): Map<string, Box> {
  return new Map(
    [...markup.matchAll(/<clipPath id="([^"]*)"[^>]*>(<rect [^>]*>)/g)].map(
      ([, id, rect]) => {
        return [
          id,
          _getLocalBox({ tag: "rect", attributes: _getAttributes(rect) }),
        ];
      },
    ),
  );
}

/**
 * The reader allows every letter an accent and a descender. A lone digit has
 * neither, and a large total would seem to reach into the name under it.
 */
function _getDigitReach({
  text,
  y,
  fontSize,
}: Readonly<Pick<DrawnText, "text" | "y" | "fontSize">>):
  | Pick<Box, "top" | "bottom">
  | undefined {
  return /^\d$/.test(text)
    ? { top: y - 0.75 * fontSize, bottom: y + 0.02 * fontSize }
    : undefined;
}

/** Reads every painted shape and text of one drawn frame. */
export function getBallotPaintFromMarkup(markup: string): BallotPaint {
  const clips = _getClips(markup);
  const shapes: PaintedShape[] = [];
  const markersAt = new Map<number, Markers>();
  const stack = [ROOT];
  // The shared text reader counts the same tokens, so both orders compare.
  (markup.match(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g) ?? []).forEach(
    (token, order) => {
      const parent = stack.at(-1) ?? ROOT;
      if (!token.startsWith("<")) {
        assert.equal(parent.clip, undefined, `${token} is cut by a clip`);
        markersAt.set(order, parent.markers);
        return;
      }
      if (token.startsWith("</")) {
        stack.pop();
        return;
      }
      const tag = token.match(/^<([\w:-]+)/)?.[1] ?? "";
      const attributes = _getAttributes(token);
      const state = _getChildState({ parent, tag, attributes, clips });
      const isInClip = stack.some((group) => {
        return group.tag === "clipPath";
      });
      if (!isInClip && ["rect", "path", "circle"].includes(tag)) {
        shapes.push(_getShape({ state, attributes, order }));
      }
      if (!token.endsWith("/>")) {
        stack.push(state);
      }
    },
  );
  return {
    shapes,
    // The shared reader refuses clips. No text is inside one, as checked above.
    texts: SvgTextEnvelopes.getTextElementEnvelopesFromMarkup(
      markup.replaceAll(/ clip-path="[^"]*"/g, ""),
    ).map((text) => {
      return {
        ...text,
        ..._getDigitReach(text),
        label: text.ariaLabel ?? text.text,
        markers: markersAt.get(text.paintIndex) ?? {},
      };
    }),
  };
}

/** Everything the shapes under one marker ink together, if anything. */
export function getInkFromShapes(
  shapes: readonly PaintedShape[],
): Box | undefined {
  const inks = shapes
    .map(({ ink }) => {
      return ink;
    })
    .filter(isDefined);
  return inks.length === 0
    ? undefined
    : _getBoxFromPoints(
        inks.flatMap(({ left, top, right, bottom }) => {
          return [
            { x: left, y: top },
            { x: right, y: bottom },
          ];
        }),
      );
}
