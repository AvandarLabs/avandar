import { prop } from "@avandar/utils";
import { parseThemedMarkup } from "../../../../../tests/helpers/parseThemedMarkup/parseThemedMarkup";
import {
  getOutlinesFromElement,
  isInsideOutlines,
  isOnStroke,
  type PaintOutline,
  type PaintPoint,
} from "./paintOutlines";

type PaintColor = readonly [red: number, green: number, blue: number];
type Paint = { color: PaintColor; alpha: number };

/** One drawn shape of a frame, with everything that decides where it shows. */
export type PaintLayer = {
  /** Every `data-` hook on the shape and the groups around it. */
  hooks: string;
  outlines: readonly PaintOutline[];
  strokeWidth: number;
  hasRoundCap: boolean;
  hasRoundJoin: boolean;
  fill?: Paint;
  stroke?: Paint;
  bounds: Readonly<{
    left: number;
    top: number;
    right: number;
    bottom: number;
  }>;
};

const SHAPES = "circle, rect, path";
/** Two paints further apart than this, summed over the channels, differ. */
const LEAST_DIFFERENCE = 12;
/** Points sampled per shape, at most; small shapes get four per unit. */
const MOST_POINTS = 1600;

function _getPaint({
  element,
  kind,
  groupOpacity,
}: Readonly<{
  element: Element;
  kind: "fill" | "stroke";
  groupOpacity: number;
}>): Paint | undefined {
  const value =
    element.closest(`[${kind}]`)?.getAttribute(kind) ??
    (kind === "fill" ? "#000000" : "none");
  const owner = element.closest(`[${kind}-opacity]`);
  const alpha =
    groupOpacity * Number(owner?.getAttribute(`${kind}-opacity`) ?? 1);
  const channels = value.match(/^#(..)(..)(..)(..)?$/u);
  if (value === "none" || alpha === 0 || !channels) {
    return undefined;
  }
  const [red, green, blue] = channels.slice(1, 4).map((channel) => {
    return Number.parseInt(channel, 16);
  });
  const own = channels[4] ? Number.parseInt(channels[4], 16) / 255 : 1;
  return { color: [red, green, blue], alpha: alpha * own };
}

function _getAncestry(element: Element): Element[] {
  const parent = element.parentElement;
  return parent ? [..._getAncestry(parent), element] : [element];
}

function _getOffset(ancestry: readonly Element[]): PaintPoint {
  return ancestry.reduce(
    (offset, element) => {
      const transform = element.getAttribute("transform");
      const [x = 0, y = 0] = transform?.startsWith("translate(")
        ? (transform.match(/-?[\d.]+/gu) ?? []).map(Number)
        : [];
      return { x: offset.x + x, y: offset.y + y };
    },
    { x: 0, y: 0 },
  );
}

function _getHooks(ancestry: readonly Element[]): string {
  return ancestry
    .flatMap((element) => {
      return Array.from(element.attributes);
    })
    .filter(({ name }) => {
      return name.startsWith("data-");
    })
    .map(({ name, value }) => {
      return `${name}="${value}"`;
    })
    .join(" ");
}

/** The room an outline takes, its corners included. */
function _getBounds({
  outlines,
  strokeWidth,
}: Pick<PaintLayer, "outlines" | "strokeWidth">): PaintLayer["bounds"] {
  const points = outlines.flatMap(prop("points"));
  const xs = points.map(({ x }) => {
    return x;
  });
  const ys = points.map(({ y }) => {
    return y;
  });
  // A miter reaches at most this many stroke widths: `MITER_LIMIT` halves.
  const reach = strokeWidth * 2;
  return {
    left: Math.min(...xs) - reach,
    top: Math.min(...ys) - reach,
    right: Math.max(...xs) + reach,
    bottom: Math.max(...ys) + reach,
  };
}

function _makeLayer(element: Element): PaintLayer {
  const ancestry = _getAncestry(element);
  const groupOpacity = ancestry.reduce((opacity, ancestor) => {
    return opacity * Number(ancestor.getAttribute("opacity") ?? 1);
  }, 1);
  const outlines = getOutlinesFromElement({
    element,
    offset: _getOffset(ancestry),
  });
  const stroke = _getPaint({ element, kind: "stroke", groupOpacity });
  const strokeWidth = stroke
    ? Number(element.getAttribute("stroke-width") ?? 1)
    : 0;
  return {
    hooks: _getHooks(ancestry),
    outlines,
    strokeWidth,
    hasRoundCap: element.getAttribute("stroke-linecap") === "round",
    hasRoundJoin: element.getAttribute("stroke-linejoin") === "round",
    fill: _getPaint({ element, kind: "fill", groupOpacity }),
    stroke,
    bounds: _getBounds({ outlines, strokeWidth }),
  };
}

/** Every shape a frame draws, first painted first. Text is left out. */
export function getPaintLayersFromMarkup(markup: string): PaintLayer[] {
  return Array.from(parseThemedMarkup(markup).querySelectorAll(SHAPES))
    .filter((element) => {
      return (
        !element.closest("defs") && element.getAttribute("width") !== "100%"
      );
    })
    .map(_makeLayer);
}

/** What one shape paints at a point, its stroke over its fill. */
function _getPaintsAt({
  layer,
  point,
}: Readonly<{ layer: PaintLayer; point: PaintPoint }>): Paint[] {
  const { left, top, right, bottom } = layer.bounds;
  if (point.x < left || point.x > right || point.y < top || point.y > bottom) {
    return [];
  }
  const { fill, stroke } = layer;
  return [
    ...(fill && isInsideOutlines({ outlines: layer.outlines, point })
      ? [fill]
      : []),
    ...(stroke && isOnStroke({ line: layer, point }) ? [stroke] : []),
  ];
}

/** The color a viewer sees at a point, after every later shape. */
export function getColorAtPoint({
  layers,
  point,
}: Readonly<{ layers: readonly PaintLayer[]; point: PaintPoint }>): PaintColor {
  return layers
    .flatMap((layer) => {
      return _getPaintsAt({ layer, point });
    })
    .reduce<PaintColor>(
      ([red, green, blue], { color, alpha }) => {
        return [
          red + (color[0] - red) * alpha,
          green + (color[1] - green) * alpha,
          blue + (color[2] - blue) * alpha,
        ];
      },
      [0, 0, 0],
    );
}

/** How far apart two colors are, summed over their channels. */
export function getColorDistance({
  first,
  second,
}: Readonly<{ first: PaintColor; second: PaintColor }>): number {
  return first.reduce((total, channel, index) => {
    return total + Math.abs(channel - second[index]);
  }, 0);
}

/** Points inside one shape's own ink, evenly spread over it. */
function _getInkPoints(layer: Readonly<PaintLayer>): PaintPoint[] {
  const { left, top, right, bottom } = layer.bounds;
  const area = (right - left) * (bottom - top);
  const step = Math.max(0.5, Math.sqrt(area / MOST_POINTS));
  const columns = Math.floor((right - left) / step);
  const rows = Math.floor((bottom - top) / step);
  return Array.from({ length: columns * rows }, (_, index) => {
    return {
      x: left + ((index % columns) + 0.5) * step,
      y: top + (Math.floor(index / columns) + 0.5) * step,
    };
  }).filter((point) => {
    return _getPaintsAt({ layer, point }).length > 0;
  });
}

/**
 * The share of one shape's ink that still changes the picture once every
 * later shape is painted: 0 is fully hidden, also when it is only the same
 * color as what lies around it.
 */
export function getVisibleShare({
  layers,
  index,
}: Readonly<{ layers: readonly PaintLayer[]; index: number }>): number {
  const layer = layers[index];
  const nearby = layers.filter(({ bounds }) => {
    return (
      bounds.left < layer.bounds.right &&
      bounds.right > layer.bounds.left &&
      bounds.top < layer.bounds.bottom &&
      bounds.bottom > layer.bounds.top
    );
  });
  const others = nearby.filter((other) => {
    return other !== layer;
  });
  const points = _getInkPoints(layer);
  const seen = points.filter((point) => {
    const distance = getColorDistance({
      first: getColorAtPoint({ layers: nearby, point }),
      second: getColorAtPoint({ layers: others, point }),
    });
    return distance > LEAST_DIFFERENCE;
  });
  return points.length === 0 ? 0 : seen.length / points.length;
}

/** The place in paint order of every shape carrying a hook. */
export function getHookedLayerIndices({
  layers,
  hook,
}: Readonly<{ layers: readonly PaintLayer[]; hook: string }>): number[] {
  return layers.flatMap(({ hooks }, index) => {
    return hooks.includes(hook) ? [index] : [];
  });
}

/** Whether a shape's outline, not its fill, crosses a box. */
export function isBoxCrossedByStroke({
  layer,
  box,
}: Readonly<{ layer: PaintLayer; box: PaintLayer["bounds"] }>): boolean {
  const columns = Array.from({ length: 24 }, (_, step) => {
    return box.left + ((step + 0.5) / 24) * (box.right - box.left);
  });
  const rows = Array.from({ length: 8 }, (_, step) => {
    return box.top + ((step + 0.5) / 8) * (box.bottom - box.top);
  });
  return (
    layer.stroke !== undefined &&
    columns.some((x) => {
      return rows.some((y) => {
        return isOnStroke({ line: layer, point: { x, y } });
      });
    })
  );
}
