import { SketchedShape } from "../../../primitives/SketchedShape";
import { getSteadySketchProfile } from "./getSteadySketchProfile";
import type { ComponentProps, ReactNode } from "react";

type Props = ComponentProps<typeof SketchedShape> & {
  stroke: string;
  strokeWidth: number;
};
/**
 * One shape of the report, smooth or hand-drawn as the theme asks. A
 * hand-drawn outline stays close to its edge and the fill keeps the exact
 * shape, so papers, tray and copy never reach each other.
 */
export function SteadyShape(props: Props): ReactNode {
  const { fill = "none", opacity, ...outline } = props;
  const { shape, profile, stroke, strokeWidth } = outline;
  if (profile.roughness === 0) {
    return <SketchedShape {...outline} fill={fill} opacity={opacity} />;
  }
  return (
    <g opacity={opacity}>
      {fill === "none" ? null : (
        <SketchedShape
          shape={shape}
          profile={{ ...profile, roughness: 0 }}
          fill={fill}
        />
      )}
      <SketchedShape
        {...outline}
        fill="none"
        profile={getSteadySketchProfile({
          shape,
          profile,
          paint: { stroke, strokeWidth, fill: "none" },
        })}
      />
    </g>
  );
}
