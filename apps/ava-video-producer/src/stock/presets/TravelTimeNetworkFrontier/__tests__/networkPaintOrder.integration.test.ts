import assert from "node:assert/strict";
import test from "node:test";
import { SvgFrames } from "../../../../../tests/helpers/SvgPaintAssertions/SvgFrames";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  NETWORK_INPUT_NAMES,
  NETWORK_INPUTS,
  networkStage,
} from "./networkStage";
import type { Input } from "../TravelTimeNetworkFrontier.schema";

const { draw, timingThemes } = networkStage;
type Shot = Readonly<{ input: Input; frame: number; themeName?: string }>;
type Point = Readonly<{ x: number; y: number }>;
type Circle = Point & Readonly<{ radius: number }>;
/** A painted circle, with its place in the order of painting. */
type Disc = Circle & Readonly<{ at: number; isFull: boolean }>;

/** How many places are checked along each colored stretch. */
const NUM_STEPS = 400;

function _isIn({
  point,
  circle,
}: Readonly<{ point: Point; circle: Circle }>): boolean {
  const distance = Math.hypot(point.x - circle.x, point.y - circle.y);
  return distance < circle.radius - 1e-6;
}

function _getDiscsFromMarkup(markup: string): Disc[] {
  return [...markup.matchAll(/<circle[^>]*>/g)].map((match) => {
    const { cx, cy, r, fill } = SvgFrames.getSvgAttributes(match[0]);
    return {
      at: match.index,
      x: Number(cx),
      y: Number(cy),
      radius: Number(r),
      isFull: fill !== "none",
    };
  });
}

/** Every stop of the map, out to its widest ring. */
function _getStops({
  nodes,
  discs,
}: Readonly<{ nodes: Input["nodes"]; discs: readonly Disc[] }>): Circle[] {
  return nodes.map((node) => {
    const point = { x: 48 + node.x * 4, y: 150 + node.y * 3.4 };
    const radii = discs.flatMap(({ x, y, radius }) => {
      return Math.hypot(x - point.x, y - point.y) < 1e-6 ? [radius] : [];
    });
    assert.ok(radii.length > 0, `${node.id} has a sign`);
    return { ...point, radius: Math.max(...radii) };
  });
}

/** Places along every colored stretch, with when it was painted. */
function _getColoredPlacesFromMarkup(
  markup: string,
): Array<{ id: string; at: number; points: Point[] }> {
  const pattern = /<g data-frontier-road="([^"]*)">\s*(<line[^>]*>)/g;
  return [...markup.matchAll(pattern)].map(({ 1: id, 2: line, index }) => {
    const ends = SvgFrames.getSvgAttributes(line);
    const [x1, y1, x2, y2] = [ends.x1, ends.y1, ends.x2, ends.y2].map(Number);
    const points = Array.from({ length: NUM_STEPS + 1 }, (_, step) => {
      const share = step / NUM_STEPS;
      return { x: x1 + share * (x2 - x1), y: y1 + share * (y2 - y1) };
    });
    return { id, at: index, points };
  });
}

/** The roads whose color is on top anywhere inside a stop. */
function _listRoadsOverStops({ input, ...shot }: Shot): string[] {
  const markup = draw({ input, ...shot });
  const discs = _getDiscsFromMarkup(markup);
  const stops = _getStops({ nodes: input.nodes, discs });
  const roads = _getColoredPlacesFromMarkup(markup);
  assert.ok(roads.length >= input.roads.length, "all roads are there");
  return roads.flatMap(({ id, at, points }) => {
    const covers = discs.filter((disc) => {
      return disc.isFull && disc.at > at;
    });
    const open = points.filter((point) => {
      return !covers.some((circle) => {
        return _isIn({ point, circle });
      });
    });
    return stops.flatMap((circle, index) => {
      const isOver = open.some((point) => {
        return _isIn({ point, circle });
      });
      return isOver ? [`road ${id} over stop ${index + 1}`] : [];
    });
  });
}

test("no colored road crosses the open stop that it passes in the dense network", () => {
  const input = NETWORK_INPUTS.dense;
  timingThemes.forEach((themeName) => {
    [54, 58, 62, 66, 70].forEach((frame) => {
      const roads = _listRoadsOverStops({ input, frame, themeName });
      assert.deepEqual(roads, [], `${themeName} f${frame}`);
    });
  });
});

test("no colored road crosses any stop on any frame", () => {
  NETWORK_INPUT_NAMES.forEach((name) => {
    const input = NETWORK_INPUTS[name];
    [...getQuarterFrames({ from: 12, to: 121 }), 150, 179].forEach((frame) => {
      const roads = _listRoadsOverStops({ input, frame });
      assert.deepEqual(roads, [], `${name} f${frame}`);
    });
  });
});
