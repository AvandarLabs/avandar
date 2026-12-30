import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  makeStockTextExtremes,
  makeVideoThemeSourceFromStockThemeExtreme,
  STOCK_THEME_EXTREMES,
  type StockThemeExtreme,
} from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import {
  NODE_TRAVERSAL_DEFAULT_INPUT,
  nodeTraversalChangedInput,
  nodeTraversalDenseInput,
} from "../../../presets/NodeTraversal/NodeTraversal.fixtures";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import { getTraversalScheduleFromRoute } from "../getTraversalScheduleFromRoute";
import type { NodeTraversalInput } from "../../../presets/NodeTraversal/NodeTraversal.schema";
import type { TraversalHop } from "../getTraversalScheduleFromRoute";

/** A walk that goes there and back, so both arms of one pair are drawn. */
const REPEATED_INPUT: NodeTraversalInput = {
  nodes: [
    { x: 150, y: 300, label: "A" },
    { x: 480, y: 300, label: "B" },
    { x: 810, y: 300, label: "C" },
  ],
  edges: [
    [0, 1],
    [1, 0],
    [1, 2],
  ],
  route: [0, 1, 0, 1, 2],
  showRouteLabel: true,
};

/** A straight column: the middle node has a line above and below it. */
const COLUMN_INPUT: NodeTraversalInput = {
  nodes: [
    { x: 480, y: 130, label: "Query", detail: "START" },
    { x: 480, y: 290, label: "Dataset", detail: "PARQUET" },
    { x: 480, y: 450, label: "Chart", detail: "FINISH" },
  ],
  edges: [
    [0, 1],
    [1, 2],
  ],
  route: [0, 1, 2],
  showRouteLabel: true,
};

/** A hub with a line at each of its four sides. */
const HUB_INPUT: NodeTraversalInput = {
  nodes: [
    { x: 480, y: 300, label: "Hub" },
    { x: 480, y: 130, label: "North" },
    { x: 760, y: 300, label: "East" },
    { x: 480, y: 460, label: "South" },
    { x: 200, y: 300, label: "West" },
  ],
  edges: [
    [1, 0],
    [0, 2],
    [2, 0],
    [0, 3],
    [4, 0],
  ],
  route: [1, 0, 2, 0, 3],
  showRouteLabel: true,
};

/** The widest labels Classic admits, which leave a node few free places. */
const LONG_LABELS_INPUT: NodeTraversalInput = {
  ...nodeTraversalDenseInput,
  nodes: nodeTraversalDenseInput.nodes.map((node) => {
    return { ...node, label: "WWWWWWWW" };
  }),
};

function _makeCrowdedInput(
  points: ReadonlyArray<readonly [number, number]>,
): NodeTraversalInput {
  return {
    nodes: points.map(([x, y], index) => {
      return {
        x,
        y,
        label: `WWWWWWW${"ABCDEFG"[index]}`,
        detail: "M".repeat(14),
      };
    }),
    edges: points.slice(1).map((_, index) => {
      return [index, index + 1];
    }),
    route: points.map((_, index) => {
      return index;
    }),
    showRouteLabel: false,
  };
}

/** Wide text on close nodes, where one label covers a whole edge. */
export const CROWDED_INPUT: NodeTraversalInput = _makeCrowdedInput([
  [345, 244],
  [618, 265],
  [547, 338],
  [398, 294],
  [390, 402],
  [339, 378],
  [396, 214],
]);

/** Repeatable crowded walks: seven wide labels in a third of the canvas. */
export function makeCrowdedInputs(count: number): NodeTraversalInput[] {
  let seed = 7;
  const pick = ({ from, to }: Readonly<{ from: number; to: number }>) => {
    seed = (seed * 48271) % 2147483647;
    return from + (seed % (to - from));
  };
  return Array.from({ length: count }, () => {
    return _makeCrowdedInput(
      Array.from({ length: 6 }).reduce<Array<readonly [number, number]>>(
        (points) => {
          const [x, y] = points[points.length - 1];
          const options = Array.from({ length: 40 }, () => {
            return [
              pick({ from: 300, to: 660 }),
              pick({ from: 180, to: 420 }),
            ] as const;
          });
          // Far enough from the last node for a line between the two.
          const farPoint = options.find((option) => {
            return Math.hypot(option[0] - x, option[1] - y) > 100;
          });
          return [...points, farPoint ?? [x === 300 ? 660 : 300, y]];
        },
        [[pick({ from: 300, to: 660 }), pick({ from: 180, to: 420 })]],
      ),
    );
  });
}

/** The walks the paint tests draw, by the name a failure shows. */
export const TRAVERSAL_SCENES: Readonly<
  Record<
    | "default"
    | "dense"
    | "changed"
    | "repeated"
    | "column"
    | "hub"
    | "long labels",
    NodeTraversalInput
  >
> = {
  default: NODE_TRAVERSAL_DEFAULT_INPUT,
  dense: nodeTraversalDenseInput,
  changed: nodeTraversalChangedInput,
  repeated: REPEATED_INPUT,
  column: COLUMN_INPUT,
  hub: HUB_INPUT,
  "long labels": LONG_LABELS_INPUT,
};

/** The shipped themes and every token extreme the paint tests draw under. */
export const TRAVERSAL_THEMES: readonly StockThemeExtreme[] = [
  ...["avandar", "figtree-studio", "inter-studio"].map((themeId) => {
    return { name: themeId, themeId, patches: [] };
  }),
  ...STOCK_THEME_EXTREMES,
  ...makeStockTextExtremes({
    fontSizeSteps: ["xl", "3xs"],
    textRoles: ["label"],
  }),
];

/** The radius of a node's disc under Classic. */
export const CLASSIC_NODE_RADIUS = 29;

/** Classic's painted perimeter: disc, ring spread and half the outline. */
export const CLASSIC_TRIM = 38.75;

/** The hops of one walk under Classic, whose docks the tests seek to. */
export function getClassicHopsFromInput(
  input: NodeTraversalInput,
): TraversalHop[] {
  return getTraversalScheduleFromRoute({
    nodes: input.nodes,
    route: input.route,
    trim: CLASSIC_TRIM,
  });
}

/** One traversal frame as markup, under Classic unless given an extreme. */
export function drawTraversal({
  input,
  frame,
  extreme,
}: Readonly<{
  input: NodeTraversalInput;
  frame: number;
  extreme?: StockThemeExtreme;
}>): string {
  const graphic = createElement(StockGraphic, {
    preset: "node-traversal",
    frame,
    input,
  });
  return renderToStaticMarkup(
    extreme
      ? createElement(VideoThemeProvider, {
          source: makeVideoThemeSourceFromStockThemeExtreme({
            extreme,
            presetId: "node-traversal",
          }),
          element: "none",
          children: graphic,
        })
      : graphic,
  );
}
