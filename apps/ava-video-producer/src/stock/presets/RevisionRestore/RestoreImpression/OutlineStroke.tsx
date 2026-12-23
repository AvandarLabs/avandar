import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Point } from "./getOutlineStrandsFromAnchors";
import type { ReactNode } from "react";

type Props = { points: readonly Point[]; accent: string; strokeWidth: number };

/** One continuous stretch of the outline that `RestoreImpression` moves. */
export function OutlineStroke({
  points,
  accent,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const profile = GraphicThemeHooks.useGraphicTokens().sketch.shape;
  // A hand-drawn line is redrawn whenever its shape changes. Drawn side by
  // side, only the two ends of the stretch change from frame to frame.
  const pieces =
    profile.roughness > 0
      ? points.slice(1).map((point, index) => {
          return [points[index], point];
        })
      : [points];
  return (
    <>
      {pieces.map((piece, index) => {
        return (
          <SteadyShape
            key={index}
            shape={{
              kind: "path",
              d: `M${piece
                .map(({ x, y }) => {
                  return `${x} ${y}`;
                })
                .join(" L")}`,
            }}
            profile={profile}
            stroke={accent}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      })}
    </>
  );
}
