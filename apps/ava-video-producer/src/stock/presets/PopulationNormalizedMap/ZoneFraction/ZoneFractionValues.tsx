import { SketchedShape } from "../../../primitives/SketchedShape";
import { PopulationCheckedLabel } from "../PopulationCheckedLabel";
import type { useZoneFractionPresentation } from "./useZoneFractionPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useZoneFractionPresentation>,
  "zone" | "input" | "frame" | "tokens" | "motion" | "y"
> & {
  index: number;
};
/** Render the zone fraction values. */
export function ZoneFractionValues(props: Readonly<Props>): ReactNode {
  return (
    <g
      opacity={props.motion.ramp(
        props.frame,
        36,
        props.motion.scale(36),
        props.motion.reveal.easing,
      )}
    >
      {props.input.keepFractionsVisible || props.frame < 108 ? (
        <g>
          <g>
            <PopulationCheckedLabel
              slotId={`zones.${props.index}.records`}
              text={String(props.zone.records)}
            />
          </g>
          <SketchedShape
            shape={{
              kind: "line",
              x1: 640,
              y1: props.y + 42,
              x2: 735,
              y2: props.y + 42,
            }}
            profile={props.tokens.sketch.shape}
            stroke={props.tokens.color.inactive}
          />
        </g>
      ) : undefined}
      <g>
        <PopulationCheckedLabel
          slotId={`zones.${props.index}.population`}
          text={String(props.zone.population)}
        />
      </g>
    </g>
  );
}
