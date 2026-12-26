import { propEq } from "@avandar/utils";
import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ObservationCard } from "./ObservationCard";
import { type Props } from "./SpineObservationShared.types";
import type { ReactNode } from "react";

function _getObservationCard(top: number, radius: number) {
  return {
    left: 50,
    top,
    width: 340,
    height: 54,
    radius,
    stroke: 0.5,
  };
}

function _getObservationValueFit({
  index,
  card,
}: Readonly<{ index: number; card: ReturnType<typeof _getObservationCard> }>) {
  return [
    {
      slotId: `observations.${index}.value`,
      fieldPath: ["observations", index, "value"],
      container: card,
    },
  ];
}
/**
 * Source identities stay readable while numeric contributions travel to a key.
 */
export function SpineObservation({
  input,
  observation,
  index,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const entityIndex = input.entities.findIndex(
      propEq("id", observation.entityId),
    ),
    sourceY = 104 + index * 60;
  const authoredIndex = input.observations.indexOf(observation);
  const targetY = 164 + entityIndex * 100;
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const card = _getObservationCard(sourceY, scales.corner(tokens.corner.chip));
  return (
    <g data-observation-row={observation.id}>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M390 ${sourceY + 25} H420 V${targetY} H455`,
        }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={tokens.color.line}
        opacity={motion.reveal(frame, 49)}
      />
      <ObservationCard
        observation={observation}
        y={sourceY}
        {...{ authoredIndex, card }}
      />
      {frame < 49 || frame >= 139 ? (
        <LabelSlots
          fits={_getObservationValueFit({ index: authoredIndex, card })}
          labels={[[String(observation.value), 60, sourceY + 50, 320, 12, 1]]}
        />
      ) : null}
    </g>
  );
}
