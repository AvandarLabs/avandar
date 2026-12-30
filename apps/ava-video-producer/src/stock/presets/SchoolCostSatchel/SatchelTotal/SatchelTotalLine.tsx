import { SceneText } from "../SceneText";
import type { SatchelTotalProps } from "./SatchelTotal.types";
import type { ReactNode } from "react";

/** The name, the amount and the unit of the total, under its brace. */
export function SatchelTotalLine({
  presentation,
}: Readonly<SatchelTotalProps>): ReactNode {
  const { brace, totalAt, layout, input, total } = presentation;
  if (presentation.frame < totalAt) {
    return undefined;
  }
  const mid = (brace.left + brace.right) / 2;
  return (
    <g>
      <SceneText
        fit={{
          slotId: "sceneLabels.total",
          fieldPath: ["sceneLabels", "total"],
        }}
        text={input.sceneLabels.total}
        anchor="end"
        slot={[mid - 36, layout.totalY, 280, 16, 3]}
      />
      <SceneText
        fit={{ slotId: "total.amount", fieldPath: ["expenses"] }}
        text={String(total)}
        anchor="middle"
        slot={[mid, layout.totalY, 80, 28, 1]}
      />
      <SceneText
        fit={{ slotId: "total.unit", fieldPath: ["unitLabel"] }}
        text={input.unitLabel}
        anchor="start"
        slot={[mid + 36, layout.totalY, 240, 16, 3]}
      />
    </g>
  );
}
