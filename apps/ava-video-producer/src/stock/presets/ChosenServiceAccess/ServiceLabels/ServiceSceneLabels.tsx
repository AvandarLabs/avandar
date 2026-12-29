import { ServiceLabels } from "./ServiceLabels";
import type { Input } from "../ChosenServiceAccess.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

const PERSON_ROOM = { y: 524, bottom: 558, width: 380, maxLines: 2 };
const CAPTION_ROOM = { x: 50, y: 577, bottom: 598, width: 860, maxLines: 2 };

/** Who the two people are, and the caption under the scene. */
export function ServiceSceneLabels({ input }: Readonly<Props>): ReactNode {
  const { participant, staff } = input.labels;
  return (
    <>
      <ServiceLabels
        step="xs"
        labels={[
          {
            ...PERSON_ROOM,
            text: participant,
            x: 50,
            fit: {
              slotId: "labels.participant",
              fieldPath: ["labels", "participant"],
            },
          },
          {
            ...PERSON_ROOM,
            text: staff,
            x: 530,
            fit: { slotId: "labels.staff", fieldPath: ["labels", "staff"] },
          },
        ]}
      />
      <ServiceLabels
        step="3xs"
        labels={[
          {
            ...CAPTION_ROOM,
            text: input.scenarioCaption,
            fit: { slotId: "scenarioCaption", fieldPath: ["scenarioCaption"] },
          },
        ]}
      />
    </>
  );
}
