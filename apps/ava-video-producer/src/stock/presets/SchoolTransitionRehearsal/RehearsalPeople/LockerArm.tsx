import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useArmStroke } from "./useArmStroke";
import type { Point } from "../rehearsalLayout.constants";
import type { ReactNode } from "react";

type Props = {
  /** The shoulder, the elbow and the hand. */
  joints: readonly Point[];
  color: string;
};

/** The learner's bent arm at the locker, in one line from shoulder to hand. */
export function LockerArm({ joints, color }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useArmStroke();
  const hand = joints[joints.length - 1];
  const corners = joints.map(({ x, y }) => {
    return `${x} ${y}`;
  });
  return (
    <g data-locker-hand="" data-hand-x={hand.x} data-hand-y={hand.y}>
      <SteadyShape
        shape={{ kind: "path", d: `M${corners.join(" L")}` }}
        profile={sketch.shape}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}
