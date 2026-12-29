import { GRID, TICKS, type Axis } from "../registrationPlaces.constants";
import type { Input } from "../CoordinateFrameRegistration.schema";

/** How the second grid names the places of the first one, in one direction. */
export type AxisTransform = { scale: number; offset: number };

/** One line of the second grid, over the first one. */
export type OverlayTick = {
  /** In numbers of the second grid. */
  value: number;
  /** Where it is on this frame, in numbers of the first grid. */
  at: number;
  /** Where it rests, in the same numbers. */
  rest: number;
};

/** The edges of the first grid along an axis, in its own numbers. */
export const EDGES = [0, GRID.most] as const;

/** Keeps a line on the very edge from being lost to rounding. */
const ROUNDING = 1e-6;
/** Fewer lines than this leave the edges to say where the grid lies. */
const FEWEST_LINES = 3;
/** The decimals of a number that an edge shows. */
const NUM_DECIMALS = 2;

/** The part of the transform that each axis has to itself. */
export function getAxisTransforms({
  scaleX,
  scaleY,
  offsetX,
  offsetY,
}: Readonly<Input["transform"]>): Record<Axis, AxisTransform> {
  return {
    x: { scale: scaleX, offset: offsetX },
    y: { scale: scaleY, offset: offsetY },
  };
}

/** Whether a place is in the first grid, its edges included. */
export function isInGrid(at: number): boolean {
  return at >= -ROUNDING && at <= GRID.most + ROUNDING;
}

/**
 * The lines of the second grid on their way. At first each one stands where
 * the first grid has the same number, as if both were one grid. In the end it
 * stands on the place that the transform gives its number.
 */
export function getOverlayTicks({
  transform: { scale, offset },
  progress,
}: Readonly<{
  transform: AxisTransform;
  /** From 0, before they set out, to 1. */
  progress: number;
}>): OverlayTick[] {
  return TICKS.map((value) => {
    const rest = (value - offset) / scale;
    return { value, rest, at: value + (rest - value) * progress };
  });
}

/** Whether so few lines rest in the first grid that its edges are named. */
export function hasNamedEdges(ticks: readonly OverlayTick[]): boolean {
  return (
    ticks.filter(({ rest }) => {
      return isInGrid(rest);
    }).length < FEWEST_LINES
  );
}

/** What the second grid calls an edge of the first one on this frame. */
export function getEdgeText({
  edge,
  transform: { scale, offset },
  progress,
}: Readonly<{
  /** In numbers of the first grid. */
  edge: number;
  transform: AxisTransform;
  progress: number;
}>): string {
  const step = 1 - progress + progress / scale;
  const value = (edge + (progress * offset) / scale) / step;
  // Decimals that change on every frame could not be read.
  const decimals = progress < 1 ? 0 : NUM_DECIMALS;
  return String(Number(value.toFixed(decimals)));
}

/**
 * The numbers that the edges of an axis rest with, the longest they ever
 * have. There are none where enough lines say where the grid lies.
 */
export function getRestingEdgeTexts(
  transform: Readonly<AxisTransform>,
): string[] {
  const areNamed = hasNamedEdges(getOverlayTicks({ transform, progress: 1 }));
  return areNamed
    ? EDGES.map((edge) => {
        return getEdgeText({ edge, transform, progress: 1 });
      })
    : [];
}
