/*
 * Reads a study's whole frame as the scene draws it: the clip each transition
 * puts on its beats, the band above them, and where a diagram's camera shows
 * its artwork. Import it after both kinds of test hooks.
 */
import { JSDOM } from "jsdom";
import { renderToStaticMarkup } from "react-dom/server";
import { makeSceneElement } from "./bodyTransitionStudies.fixtures";
import type { Bounds, StudyScene } from "./bodyTransitionStudies.fixtures";

type Point = Readonly<{ x: number; y: number }>;
/** An aperture's opening, as the incoming beat is clipped to it. */
export type Opening = Point & Readonly<{ radius: number }>;
/** One film frame of a study, drawn with its transition. */
export type DrawnScene = Readonly<{ scene: StudyScene; document: Document }>;

const STAGE = { width: 1600, height: 840 };
/** One parser for every frame, because each JSDOM window keeps its memory. */
const PARSER = new new JSDOM().window.DOMParser();

/** Reads a film frame that is already drawn. */
export function parseScene({
  scene,
  markup,
}: Readonly<{ scene: StudyScene; markup: string }>): DrawnScene {
  return { scene, document: PARSER.parseFromString(markup, "text/html") };
}

/** Draws a whole film frame. */
export function drawScene({
  scene,
  frame,
}: Readonly<{ scene: StudyScene; frame: number }>): DrawnScene {
  return parseScene({
    scene,
    markup: renderToStaticMarkup(makeSceneElement({ scene, frame })),
  });
}

function _getBeat({
  drawn: { scene, document },
  beatIndex,
}: Readonly<{ drawn: DrawnScene; beatIndex: number }>): Element {
  const { id } = scene.plan.beats[beatIndex];
  const beat = document.querySelector(`[data-continuity-beat="${id}"]`);
  if (!beat) {
    throw new Error(`${id} is not on this frame`);
  }
  return beat;
}

/** The clip a transition puts on a beat, or an empty string without one. */
export function getBeatClip(
  options: Readonly<{ drawn: DrawnScene; beatIndex: number }>,
): string {
  const style = _getBeat(options).parentElement?.getAttribute("style") ?? "";
  return /clip-path:\s*([^;]+)/.exec(style)?.[1] ?? "";
}

/** The circle the incoming beat is seen through. */
export function getOpening(drawn: DrawnScene): Opening {
  const clip = getBeatClip({ drawn, beatIndex: 1 });
  const circle = /^circle\(([\d.e-]+)px at ([\d.]+)px ([\d.]+)px\)$/.exec(clip);
  if (!circle) {
    throw new Error(`Expected a circle, not "${clip}"`);
  }
  const [radius, x, y] = circle.slice(1).map(Number);
  return { radius, x, y };
}

/** The middle of the ring around an aperture, on frames that draw it. */
export function getRingCenter({ document }: DrawnScene): Point | undefined {
  const ring = document.querySelector("[data-aperture-ring] circle");
  return ring
    ? { x: Number(ring.getAttribute("cx")), y: Number(ring.getAttribute("cy")) }
    : undefined;
}

/**
 * Where a frame shows a point of a beat's diagram. It follows the browser: the
 * diagram's `svg` fits its view box in the middle of the area the theme's
 * insets leave.
 */
export function getDrawnPoint({
  drawn,
  beatIndex,
  point,
}: Readonly<{ drawn: DrawnScene; beatIndex: number; point: Point }>): Point {
  const svg = _getBeat({ drawn, beatIndex }).querySelector("svg[viewBox]")!;
  const [left, top, width, height] = svg
    .getAttribute("viewBox")!
    .split(" ")
    .map(Number);
  const { graphicInset } = drawn.scene.theme.semantic.layout.stage;
  const { x: side = 0, top: above = 0, bottom: below = 0 } = graphicInset;
  const area = {
    width: STAGE.width - 2 * side,
    height: STAGE.height - above - below,
  };
  const scale = Math.min(area.width / width, area.height / height);
  return {
    x: side + area.width / 2 + scale * (point.x - left - width / 2),
    y: above + area.height / 2 + scale * (point.y - top - height / 2),
  };
}

/** The nearest and farthest distance from a point to bounds. */
export function getDistances({
  from: { x, y },
  to: { left, top, right, bottom },
}: Readonly<{ from: Point; to: Bounds }>): {
  nearest: number;
  farthest: number;
} {
  return {
    nearest: Math.hypot(
      Math.max(left - x, 0, x - right),
      Math.max(top - y, 0, y - bottom),
    ),
    farthest: Math.hypot(
      Math.max(x - left, right - x),
      Math.max(y - top, bottom - y),
    ),
  };
}

/** The band over a wipe's seam and the colour under its fill, if drawn. */
export function getBand({
  document,
}: DrawnScene): { left: number; right: number; base: string } | undefined {
  const band = document.querySelector<HTMLElement>("[data-wipe-band]");
  if (!band) {
    return undefined;
  }
  const style = band.getAttribute("style")!;
  const [, left] = /(?:^|;)left:(-?[\d.e-]+)(?:px)?/.exec(style)!;
  const [, width] = /(?:^|;)width:([\d.]+)px/.exec(style)!;
  return {
    left: Number(left),
    right: Number(left) + Number(width),
    base: /background-color:(#[\da-f]+)/i.exec(style)?.[1] ?? "none",
  };
}
