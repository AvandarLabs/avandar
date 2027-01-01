import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { parseThemedMarkup } from "../../../../../tests/helpers/parseThemedMarkup/parseThemedMarkup";
import { PlanarPolygon } from "../../../geography/PlanarPolygon/PlanarPolygon";
import { getMapPointFromPosition } from "../getMapPointFromPosition";
import { LAYER_INPUTS, layerStage } from "./layerStage";
import type { Input } from "../GisLayerIntersectionTally.schema";

type Position = [number, number];
type Region = "both" | "only the first" | "only the second" | "neither";

const REGIONS: readonly Region[] = [
  "both",
  "only the first",
  "only the second",
  "neither",
];
/** The regions that each rule picks. */
const PICKED: Record<Input["operation"], Region> = {
  intersection: "both",
  "first-minus-second": "only the first",
};
const [first, second] = LAYER_INPUTS.default.layers;

/** A first layer with a bay that the second one fills. */
const concave: Input = {
  ...LAYER_INPUTS.default,
  layers: [
    {
      ...first,
      polygon: [
        [10.5, 10.5],
        [90.5, 10.5],
        [90.5, 90.5],
        [60.5, 90.5],
        [60.5, 40.5],
        [40.5, 40.5],
        [40.5, 90.5],
        [10.5, 90.5],
      ],
    },
    {
      ...second,
      polygon: [
        [25.5, 25.5],
        [75.5, 25.5],
        [75.5, 95.5],
        [25.5, 95.5],
      ],
    },
  ],
};

/** Positions all over the map, off the round numbers that borders have. */
const SAMPLES = Array.from({ length: 33 * 33 }, (_, index): Position => {
  return [1.3 + (index % 33) * 3.03, 1.3 + Math.floor(index / 33) * 3.03];
});

function _isIn({
  position,
  polygon,
}: Readonly<{ position: Position; polygon: readonly Position[] }>): boolean {
  const place = PlanarPolygon.getPointClassification({
    point: position,
    polygon: [...polygon],
  });
  return place === "inside";
}

/** Where the input itself says a position lies. */
function _getRegion({
  position,
  layers,
}: Readonly<{ position: Position; layers: Input["layers"] }>): Region {
  const [isInFirst, isInSecond] = layers.map(({ polygon }) => {
    return _isIn({ position, polygon });
  });
  if (isInFirst) {
    return isInSecond ? "both" : "only the first";
  }
  return isInSecond ? "only the second" : "neither";
}

/** Whether a drawn rectangle or a path of straight lines covers a point. */
function _isOnShape({
  position,
  shape,
}: Readonly<{ position: Position; shape: Element }>): boolean {
  if (shape.tagName === "rect") {
    const [x, y, width, height] = ["x", "y", "width", "height"].map((name) => {
      return Number(shape.getAttribute(name));
    });
    const [left, top] = position;
    return left > x && left < x + width && top > y && top < y + height;
  }
  const corners = shape.getAttribute("d")!.matchAll(/[ML] ?(\S+) ([^\sLZ]+)/g);
  const polygon = [...corners].map(([, x, y]): Position => {
    return [Number(x), Number(y)];
  });
  return _isIn({ position, polygon });
}

/** The shapes inside the clip or the mask that an element names. */
function _getNamedShapes({
  element,
  attribute,
}: Readonly<{
  element: Element;
  attribute: "clip-path" | "mask";
}>): Element[] | undefined {
  const name = element.getAttribute(attribute)?.match(/#([^)]*)/)?.[1];
  return name === undefined
    ? undefined
    : [...element.ownerDocument.getElementById(name)!.children];
}

/** Whether the clip and the mask of one element let a point through. */
function _isLetThrough({
  position,
  element,
}: Readonly<{ position: Position; element: Element }>): boolean {
  const clips = _getNamedShapes({ element, attribute: "clip-path" });
  const masks = _getNamedShapes({ element, attribute: "mask" });
  const isOn = (shape: Element): boolean => {
    return _isOnShape({ position, shape });
  };
  // The last shape of a mask that covers a point decides about it.
  const decisive = masks?.filter(isOn).at(-1);
  return (
    (!clips || clips.some(isOn)) &&
    (!masks || decisive?.getAttribute("fill") === "white")
  );
}

/** Every element from one up to the root, itself first. */
function _getAncestry(element: Element): Element[] {
  const parent = element.parentElement;
  return parent ? [element, ..._getAncestry(parent)] : [element];
}

/** How opaque the hatch of the area is on a position of the map, or 0. */
function _makeHatchReader(
  markup: string,
): (position: Readonly<Position>) => number {
  const hatches = parseThemedMarkup(markup).querySelectorAll(
    '[data-result-geometry] [fill$="-hatch)"]',
  );
  const parts = [...hatches].map((shape) => {
    return { shape, ancestry: _getAncestry(shape) };
  });
  return (authored) => {
    const { x, y } = getMapPointFromPosition(authored);
    const position: Position = [x, y];
    const painted = parts.find(({ shape, ancestry }) => {
      return (
        _isOnShape({ position, shape }) &&
        ancestry.every((element) => {
          return _isLetThrough({ position, element });
        })
      );
    });
    return (painted?.ancestry ?? []).reduce(
      (opacity, element) => {
        return opacity * Number(element.getAttribute("opacity") ?? 1);
      },
      painted ? 1 : 0,
    );
  };
}

(["intersection", "first-minus-second"] as const).forEach((operation) => {
  Object.entries({
    default: LAYER_INPUTS.default,
    changed: LAYER_INPUTS.changed,
    noneChosen: LAYER_INPUTS.noneChosen,
    concave,
  }).forEach(([name, source]) => {
    test(`the hatch covers the chosen region and no other one: ${operation}, ${name}`, () => {
      const input = { ...source, operation };
      const samples = SAMPLES.map((position) => {
        return {
          position,
          region: _getRegion({ position, layers: input.layers }),
        };
      });
      const read = {
        before: _makeHatchReader(layerStage.draw({ frame: 67.75, input })),
        whole: _makeHatchReader(layerStage.draw({ frame: 80, input })),
      };
      REGIONS.forEach((region) => {
        const own = samples.filter(propEq("region", region));
        const isEmpty = name === "noneChosen" && region === "both";
        assert.equal(own.length === 0, isEmpty, `samples of ${region}`);
        own.forEach(({ position }) => {
          const where = `${region} ${position.join(" ")}`;
          assert.equal(read.before(position), 0, `${where} before its cue`);
          const expected = region === PICKED[operation] ? 1 : 0;
          assert.equal(read.whole(position), expected, where);
        });
      });
    });
  });
});
