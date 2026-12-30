import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RoomLabel } from "./RoomLabel";
import type { Input } from "./ClassroomAccessRearrangement.schema";
import type { ClassroomSchedule } from "./getClassroomSchedule";
import type { ClassroomType } from "./useClassroomType";
import type { ReactNode } from "react";

type Props = {
  adaptations: Input["adaptations"];
  frame: number;
  schedule: ClassroomSchedule;
  type: ClassroomType;
};

/** From one label to the next. */
const PITCH = 300;

/** The names of the chosen changes, each from the frame it is complete on. */
export function AdaptationLabels({
  adaptations,
  frame,
  schedule: { changes, settled },
  type,
}: Readonly<Props>): ReactNode {
  const { positive } = GraphicThemeHooks.useGraphicTokens().color;
  return adaptations.map(({ id, label, kind }, index) => {
    return (
      <CueFadeIn
        key={id}
        frame={frame}
        cue={changes[kind]?.to ?? settled}
        last={settled}
        step="reveal"
      >
        <RoomLabel
          word="adaptation"
          type={type}
          text={label}
          color={positive}
          shift={index * PITCH}
          fit={{
            slotId: `adaptations.${index}.label`,
            fieldPath: ["adaptations", index, "label"],
          }}
        />
      </CueFadeIn>
    );
  });
}
