import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { PlaceSign } from "./PlaceSign";
import type { DisplacementCues } from "./getDisplacementCues";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<ComponentProps<typeof PlaceSign>, "state"> & {
  frame: number;
  cues: DisplacementCues;
  /** What appears together with the sign. */
  children?: ReactNode;
};

/**
 * The full sign of a place that is given out. On both maps and in both lists
 * it appears on the same frame in the same way.
 */
export function GivenSign({
  frame,
  cues: { given, givenWhole },
  children,
  ...sign
}: Readonly<Props>): ReactNode {
  return (
    <CueFadeIn frame={frame} cue={given} last={givenWhole} step="reveal">
      <PlaceSign {...sign} state="given" />
      {children}
    </CueFadeIn>
  );
}
