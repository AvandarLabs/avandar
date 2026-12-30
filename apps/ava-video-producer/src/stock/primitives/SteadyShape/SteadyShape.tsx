import { SketchedShape } from "../SketchedShape";
import { getSteadySketchProfile } from "./getSteadySketchProfile/getSteadySketchProfile";
import type { ComponentProps, ReactNode } from "react";

type Props = ComponentProps<typeof SketchedShape> & {
  stroke: string;
};

/**
 * A shape drawn smooth or by hand, as its profile asks, that never leaves its
 * place: a hand-drawn line keeps within about 1.5 units of its edge, an ellipse
 * strays by up to 3% of its radius besides, and the fill keeps the exact
 * shape. Use it for large shapes and for anything that text or
 * another shape stands next to. A small free-standing mark may stay a
 * `SketchedShape`, which wobbles as far as the theme says.
 */
export function SteadyShape(props: Props): ReactNode {
  const { fill = "none", opacity, ...outline } = props;
  const { shape, profile, stroke, strokeWidth = 1 } = outline;
  if (profile.roughness === 0) {
    return <SketchedShape {...outline} fill={fill} opacity={opacity} />;
  }
  return (
    <g opacity={opacity}>
      {fill === "none" ? undefined : (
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
