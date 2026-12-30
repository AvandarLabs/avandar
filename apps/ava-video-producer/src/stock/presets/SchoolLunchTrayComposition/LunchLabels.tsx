import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { LUNCH_PLACES } from "./lunchPlaces.constants";
import type { Input } from "./SchoolLunchTrayComposition.schema";
import type { LunchType } from "./useLunchType";
import type { ReactNode } from "react";

type Props = { input: Input; type: LunchType };

const LINE = { x: LUNCH_PLACES.left, width: 880, maxLines: 1 };

/** The title over the plan, and the note at the bottom. */
export function LunchLabels({
  input: { caption, labels },
  type,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <LabelInRoom
        {...LINE}
        y={32 + type.title.drop}
        bottom={44}
        text={labels.plan}
        fontSize={type.title.fontSize}
        fit={{ slotId: "labels.plan", fieldPath: ["labels", "plan"] }}
      />
      <LabelInRoom
        {...LINE}
        y={588 + type.caption.drop}
        bottom={598}
        text={caption}
        fontSize={type.caption.fontSize}
        fit={{ slotId: "caption", fieldPath: ["caption"] }}
      />
    </>
  );
}
