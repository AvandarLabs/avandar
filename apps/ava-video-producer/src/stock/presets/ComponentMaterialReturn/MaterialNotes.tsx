import { MATERIAL_WORDS } from "./materialWords.constants";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ComponentMaterialReturn.schema";
import type { MaterialType } from "./useMaterialType";
import type { ReactNode } from "react";

type Props = { input: Input; type: MaterialType };

const ACTOR_FIT = {
  slotId: "decision.actorLabel",
  fieldPath: ["decision", "actorLabel"],
};
const ACTION_FIT = {
  slotId: "decision.actionLabel",
  fieldPath: ["decision", "actionLabel"],
};
const DISCLAIMER_FIT = {
  slotId: "copy.disclaimer",
  fieldPath: ["copy", "disclaimer"],
};

/** Who acts and what they do, and the note at the foot of the stage. */
export function MaterialNotes({
  input: { copy, decision },
  type,
}: Readonly<Props>): ReactNode {
  const { heading, left, note, width } = MATERIAL_WORDS;
  const headingRoom = {
    y: heading.y,
    bottom: heading.bottom,
    width: heading.columnWidth,
    maxLines: 2,
    type: type.heading,
  };
  return (
    <g>
      <SceneLabel
        {...headingRoom}
        text={decision.actorLabel}
        fit={ACTOR_FIT}
        x={left}
      />
      <SceneLabel
        {...headingRoom}
        text={decision.actionLabel}
        fit={ACTION_FIT}
        x={heading.rightX}
      />
      <SceneLabel
        {...note}
        text={copy.disclaimer}
        fit={DISCLAIMER_FIT}
        x={left}
        width={width}
        maxLines={1}
        type={type.note}
      />
    </g>
  );
}
