import { SketchedShape } from "../../../primitives/SketchedShape";
import type { useDonorTokenPresentation } from "./useDonorTokenPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useDonorTokenPresentation>,
  "tokens" | "accent" | "radius" | "strokeWidth"
>;
/** Render the donor token outline. */
export function DonorTokenOutline(props: Readonly<Props>): ReactNode {
  return (
    <SketchedShape
      shape={{ kind: "circle", cx: 0, cy: 0, r: props.radius }}
      profile={props.tokens.sketch.shape}
      fill={props.tokens.color.surface}
      stroke={props.accent}
      strokeWidth={props.strokeWidth}
    />
  );
}
