import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useArmStroke } from "./useArmStroke";
import type { Point } from "../rehearsalLayout.constants";
import type { ReactNode } from "react";

type Props = { shoulder: Point; elbow: Point; hand: Point; color: string };

/** The learner's bent arm at the locker: the upper arm and then the forearm. */
export function LockerArm({
  shoulder,
  elbow,
  hand,
  color,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useArmStroke();
  const line = {
    profile: sketch.shape,
    stroke: color,
    strokeWidth,
    strokeLinecap: "round",
  } as const;
  const [upperArm, forearm] = [
    { from: shoulder, to: elbow },
    { from: elbow, to: hand },
  ].map(({ from, to }) => {
    return {
      kind: "line",
      x1: from.x,
      y1: from.y,
      x2: to.x,
      y2: to.y,
    } as const;
  });
  return (
    <g>
      <g data-locker-arm="">
        <SteadyShape {...line} shape={upperArm} />
      </g>
      <g data-locker-hand="" data-hand-x={hand.x} data-hand-y={hand.y}>
        <SteadyShape {...line} shape={forearm} />
      </g>
    </g>
  );
}
