import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSidedX, STORMWATER_PLACES } from "../stormwaterPlaces.constants";
import { WaterLine } from "./WaterLine";
import type { StormwaterType } from "../StormwaterLabel/useStormwaterType";
import type { Input } from "../StormwaterStorageSpill.schema";
import type { StormwaterState } from "../useStormwaterState";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  type: StormwaterType;
  state: StormwaterState;
  accent: string;
};

/** The widest line that still leaves the arrowhead a head. */
const WIDEST = 6;

/** The storm water, from its label down to the surface it meets. */
export function StormInflow({
  input: { copy, overflowSide: side },
  type,
  state,
  accent,
}: Readonly<Props>): ReactNode {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { inflow, inflowLabel } = STORMWATER_PLACES;
  const points = [
    { x: inflow.x, y: inflow.top },
    { x: inflow.x, y: state.surfaceY },
  ];
  return (
    <>
      <LabelInRoom
        {...inflowLabel}
        x={getSidedX({ x: inflowLabel.x, side })}
        anchor={side === "left" ? "end" : "start"}
        text={copy.inflow}
        fontSize={type.name}
        maxLines={4}
        fit={{ slotId: "copy.inflow", fieldPath: ["copy", "inflow"] }}
      />
      <g data-inflow>
        <WaterLine
          points={points}
          progress={state.inflow}
          color={accent}
          strokeWidth={Math.min(scales.stroke(stroke.heavy), WIDEST)}
        />
      </g>
    </>
  );
}
