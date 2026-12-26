import { SceneText } from "../SceneText";
import type { ReactNode } from "react";

/** Paints activity paper number at its authored placement. */
export function ActivityPaperNumber({
  index,
  x,
  radius,
}: Readonly<{ index: number; x: number; radius: number }>): ReactNode {
  return (
    <SceneText
      text={String(index + 1)}
      fieldPath={["returnActivities", index]}
      slotId={`returnActivities.${index}.paperNumber`}
      canvasOffset={{ x, y: 365 }}
      container={{
        left: -22,
        top: -23,
        width: 44,
        height: 46,
        radius,
        stroke: 0.5,
      }}
      anchor="middle"
      slot={[0, 19, 36, 12, 1]}
    />
  );
}
