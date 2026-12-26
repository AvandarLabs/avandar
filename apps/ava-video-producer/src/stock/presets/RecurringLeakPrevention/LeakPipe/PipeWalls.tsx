import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { JOINT } from "../leakLayout.constants";
import type { ReactNode } from "react";

const WALLS = "M200 245 H750 V340 M200 275 H720 V340";
/** Where the outlet's water goes, whether it runs or not. */
const DRAIN = "M714 440 h42";
/** The two halves of the joint's flange, outside the pipe. */
const FLANGE = { width: 22, height: 9, rises: [-26, 17] };

/** The pipe with its joint, and the drain under its outlet. */
export function PipeWalls({ accent }: Readonly<{ accent: string }>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const color = useQuietLineColor({ accent, on: "ground" });
  const line = {
    profile: sketch.shape,
    stroke: color,
    strokeWidth: useCappedStroke("emphasis"),
  };
  return (
    <>
      <g data-pipe="walls">
        <SteadyShape shape={{ kind: "path", d: WALLS }} {...line} />
      </g>
      <g data-pipe="drain">
        <SteadyShape shape={{ kind: "path", d: DRAIN }} {...line} />
      </g>
      <g data-pipe="joint">
        {FLANGE.rises.map((rise) => {
          return (
            <SteadyRect
              key={rise}
              x={JOINT.x - FLANGE.width / 2}
              y={JOINT.y + rise}
              width={FLANGE.width}
              height={FLANGE.height}
              fill={accent}
            />
          );
        })}
      </g>
    </>
  );
}
