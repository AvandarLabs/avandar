/*
 * Reads what a study's frame shows while one beat hands over to the next: how
 * far each beat has moved, how strong its layer and its words are, and which
 * titles stand. Import it after both kinds of test hooks.
 */
import { drawScene } from "./drawnStudyScene.fixtures";
import type { StudyScene } from "./bodyTransitionStudies.fixtures";

/** One beat of a drawn frame. */
type DrawnBeat = Readonly<{
  /** Stage pixels its layer is moved to the right. */
  shift: number;
  /** Strength of the layer, artwork and words alike. */
  opacity: number;
  /** Strength of its words within that layer. */
  ink: number;
  /** Blur of the layer, in stage pixels. */
  blur: number;
  /** The part of the diagram its camera shows. */
  viewBox: string;
}>;
/** A title a frame draws, with the header's own style. */
type DrawnTitle = Readonly<{
  text: string;
  opacity: number;
  inLane: boolean;
  style: string;
}>;
/** Everything one film frame shows of a handoff. */
export type DrawnHandoff = Readonly<{
  /** The beats on screen, or undefined for one that is not. */
  beats: ReadonlyArray<DrawnBeat | undefined>;
  titles: readonly DrawnTitle[];
  /** The words of the shared object, if it is visible at all. */
  token?: string;
  document: Document;
}>;

/** A number a style sets, or `fallback` where it sets none. */
function _readStyle({
  style,
  pattern,
  fallback,
}: Readonly<{ style: string; pattern: RegExp; fallback: number }>): number {
  const value = pattern.exec(style)?.[1];
  return value === undefined ? fallback : Number(value);
}

/** A beat's layer, as the transitions on both sides of it present it. */
function _getBeat({
  document,
  id,
}: Readonly<{ document: Document; id: string }>): DrawnBeat | undefined {
  const beat = document.querySelector(`[data-continuity-beat="${id}"]`);
  if (!beat) {
    return undefined;
  }
  const layers: string[] = [];
  for (
    let layer = beat.parentElement;
    layer && layer !== document.body;
    layer = layer.parentElement
  ) {
    layers.push(layer.getAttribute("style") ?? "");
  }
  const sum = (pattern: RegExp) => {
    return layers.reduce((total, style) => {
      return total + _readStyle({ style, pattern, fallback: 0 });
    }, 0);
  };
  return {
    shift: sum(/translateX\((-?[\d.e-]+)px\)/),
    blur: sum(/blur\((-?[\d.e-]+)px\)/),
    opacity: layers.reduce((product, style) => {
      const pattern = /(?:^|;)opacity:(-?[\d.e-]+)/;
      return product * _readStyle({ style, pattern, fallback: 1 });
    }, 1),
    ink: _readStyle({
      style:
        beat.querySelector("[data-beat-words]")?.getAttribute("style") ?? "",
      pattern: /--continuity-beat-ink:(-?[\d.e-]+)/,
      fallback: 1,
    }),
    viewBox: beat.querySelector("svg[viewBox]")?.getAttribute("viewBox") ?? "",
  };
}

/** Draws one film frame, whole or between two, and reads its handoff. */
export function drawHandoff({
  scene,
  frame,
}: Readonly<{ scene: StudyScene; frame: number }>): DrawnHandoff {
  const { document } = drawScene({ scene, frame });
  const label = scene.plan.beats[0].token?.label;
  const token = Array.from(document.querySelectorAll("span")).find((span) => {
    return label !== undefined && span.textContent === label;
  })?.parentElement;
  const isTokenVisible =
    token && Number(/opacity:([\d.e-]+)/.exec(token.outerHTML)?.[1] ?? 1) > 0;
  return {
    beats: scene.plan.beats.map(({ id }) => {
      return _getBeat({ document, id });
    }),
    titles: Array.from(document.querySelectorAll("header")).map((header) => {
      return {
        text: header.textContent!,
        opacity: Number(header.style.opacity || 1),
        inLane: header.closest("[data-continuity-beat]") === null,
        style: header.getAttribute("style") ?? "",
      };
    }),
    token: isTokenVisible ? label : undefined,
    document,
  };
}
