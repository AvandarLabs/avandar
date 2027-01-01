import { prop } from "@avandar/utils";
/*
 * Reads the record study: the frame its interface plays, the tag that names
 * the record, and the walk that explains one of its values. Import it after
 * both kinds of test hooks.
 */
import recordStudy from "../../../../storyboards/explainers/study-record-to-relationships.json";
import { cacheByMarkup } from "../../../../tests/helpers/cacheByMarkup/cacheByMarkup";
import { parseThemedMarkup } from "../../../../tests/helpers/parseThemedMarkup/parseThemedMarkup";
import {
  readTraversalInk,
  type TraversalInk,
} from "../../../stock/graphics-networks/NodeTraversal/__tests__/traversalInk";
import {
  type Bounds,
  drawDiagram,
  getStagePaint,
  makeStudyScene,
  type StudyScene,
  toStageBounds,
} from "./bodyTransitionStudies.fixtures";
import { drawScene } from "./drawnStudyScene.fixtures";
import type { NodeTraversalInput } from "../../../stock/presets/NodeTraversal/NodeTraversal.schema";

type SceneFrame = { scene: StudyScene; frame: number };
type Point = { x: number; y: number };
/** The tag that names the record, as one frame draws it. */
type RecordTag = Bounds & Readonly<{ label: string; opacity: number }>;
/** The walk on one frame, in the diagram's own units. */
type RecordWalk = {
  /** The markup of each node, in the order of the nodes. */
  nodes: string[];
  /** Whether the walk has reached each node. */
  visited: boolean[];
  /** The middle of the mark that walks. */
  marker: Point;
  /** The names in the route summary, or undefined while it does not show. */
  summary?: string;
};

/** The record study under a theme, with a variant's changes. */
export function makeRecordScene(
  options: Omit<Parameters<typeof makeStudyScene>[0], "study"> = {},
): StudyScene {
  return makeStudyScene({ study: recordStudy, ...options });
}

/** What the study's diagram is asked to draw. */
export function getWalkInput({
  plan,
}: Readonly<StudyScene>): NodeTraversalInput {
  const { content } = plan.beats[1];
  if (
    content.kind !== "stock" ||
    content.request.preset !== "node-traversal" ||
    !content.request.input
  ) {
    throw new Error("The record study explains its value with a walk");
  }
  return content.request.input;
}

/** The frame of the product's own clock a film frame shows, if any. */
export function getProductFrame(
  options: Readonly<SceneFrame>,
): number | undefined {
  const frame = drawScene(options)
    .document.querySelector("[data-product-frame]")
    ?.getAttribute("data-product-frame");
  return frame ? Number(frame) : undefined;
}

/** Every tag a film frame draws, faded ones included. */
export function listRecordTags({
  scene,
  frame,
}: Readonly<SceneFrame>): RecordTag[] {
  const names = scene.plan.beats.map(({ token }) => {
    return token?.label;
  });
  const { document } = drawScene({ scene, frame });
  return Array.from(document.querySelectorAll("span")).flatMap((span) => {
    const label = span.textContent;
    const style = span.parentElement?.style;
    if (!style || !names.includes(label)) {
      return [];
    }
    const [left, top, width, height] = [
      style.left,
      style.top,
      style.width,
      style.height,
    ].map(Number.parseFloat);
    const box = { left, top, right: left + width, bottom: top + height };
    return [{ label, opacity: Number(style.opacity || 1), ...box }];
  });
}

/** Reads the walk a drawn diagram shows, with its nodes by their index. */
const _readDrawnWalk = cacheByMarkup((markup) => {
  const document = parseThemedMarkup(markup);
  const nodes = Array.from(document.querySelectorAll("[data-traversal-node]"));
  const marker = document.querySelector("[data-active-marker]")!;
  const summary = document.querySelector("[data-route-summary]");
  return {
    nodes: Object.fromEntries(
      nodes.map((node) => {
        return [
          node.getAttribute("data-traversal-node")!,
          {
            markup: node.outerHTML,
            isVisited: node.getAttribute("data-visited") === "true",
          },
        ];
      }),
    ),
    marker: {
      x: Number(marker.getAttribute("cx")),
      y: Number(marker.getAttribute("cy")),
    },
    summary:
      Number(summary?.getAttribute("opacity") ?? 0) > 0
        ? (summary?.getAttribute("data-route-summary") ?? undefined)
        : undefined,
  };
});

/** Reads the walk on a frame of its beat. */
export function readRecordWalk({
  scene,
  beatFrame,
}: Readonly<{ scene: StudyScene; beatFrame: number }>): RecordWalk {
  const drawn = _readDrawnWalk(drawDiagram({ scene, beatIndex: 1, beatFrame }));
  const nodes = getWalkInput(scene).nodes.map((_node, index) => {
    const node = drawn.nodes[index];
    if (!node) {
      throw new Error(`Node ${index} is not on this frame`);
    }
    return node;
  });
  return {
    nodes: nodes.map(prop("markup")),
    visited: nodes.map(prop("isVisited")),
    marker: drawn.marker,
    summary: drawn.summary,
  };
}

/**
 * Every line and label the walk paints on a frame of its beat. It parses the
 * frame in a window of its own, so read it for a few frames only.
 */
export function readRecordInk(
  options: Readonly<{ scene: StudyScene; beatFrame: number }>,
): TraversalInk {
  return readTraversalInk(drawDiagram({ ...options, beatIndex: 1 }));
}

/** How far a theme's node and its walking mark reach from their middle. */
export function getWalkReach({ theme }: Readonly<StudyScene>): {
  node: number;
  marker: number;
} {
  const { radiusLg, ringSpread, coreRadius, coreGrowth, strokeWidth } =
    theme.components.Node;
  const line = (strokeWidth * theme.semantic.stroke.scale) / 2;
  return {
    node: radiusLg + ringSpread + line,
    marker: coreRadius + coreGrowth + ringSpread + line,
  };
}

/** Everything the diagram paints that a tag could touch, on the stage. */
export function listWalkBounds({
  scene,
  beatFrame,
}: Readonly<{ scene: StudyScene; beatFrame: number }>): Bounds[] {
  const options = { scene, beatIndex: 1, beatFrame };
  const { labels, boxes } = getStagePaint(options);
  const reach = getWalkReach(scene).node;
  const circles = getWalkInput(scene).nodes.map(({ x, y }) => {
    const bounds = {
      left: x - reach,
      top: y - reach,
      right: x + reach,
      bottom: y + reach,
    };
    return toStageBounds({ ...options, bounds });
  });
  return [...labels, ...boxes, ...circles];
}

/** The clear space between two bounds, or 0 where they meet. */
export function getClearSpace({
  first,
  second,
}: Readonly<{ first: Bounds; second: Bounds }>): number {
  return Math.hypot(
    Math.max(first.left - second.right, 0, second.left - first.right),
    Math.max(first.top - second.bottom, 0, second.top - first.bottom),
  );
}
