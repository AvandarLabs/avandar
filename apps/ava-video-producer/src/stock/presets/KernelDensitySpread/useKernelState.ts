import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getKernelCells, type KernelCell } from "./getKernelCells";
import { KERNEL_CUES } from "./kernelCues.constants";
import type { Input } from "./KernelDensitySpread.schema";

/** What the field shows on one frame. */
export type KernelState = {
  /** The radius that the cells and the circles have. */
  radius: number;
  /** How much of each point has been added, from 0 to 1. */
  shares: number[];
  cells: KernelCell[];
};

/**
 * The state of the field on a frame. The points add their parts one after the
 * other, each once the one before it is complete, and only then the radius
 * changes. Every part of the graphic reads this one state.
 */
export function useKernelState({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): KernelState {
  const { easing } = GraphicThemeHooks.useGraphicMotion().travel;
  const { initial, final } = input.radii;
  const { parts, partsWhole, spread, spreadWhole } = KERNEL_CUES;
  const frames = (partsWhole - parts) / input.points.length;
  const shares = input.points.map((_, index) => {
    const from = parts + index * frames;
    const to = index === input.points.length - 1 ? partsWhole : from + frames;
    return getSteadyProgress({ frame, from, to, easing });
  });
  const progress = getSteadyProgress({
    frame,
    from: spread,
    to: spreadWhole,
    easing,
  });
  const isSettled = frame >= spreadWhole;
  const radius = isSettled
    ? final
    : Motion.mix({ t: progress, from: initial, to: final });
  return { radius, shares, cells: getKernelCells({ input, radius, shares }) };
}
