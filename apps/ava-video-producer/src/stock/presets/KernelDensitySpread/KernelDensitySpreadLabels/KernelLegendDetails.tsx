import { FitText } from "../../../primitives/FitText/FitText";
import type { Input } from "../KernelDensitySpread.schema";
import type { ReactNode } from "react";

/** Paints the modeled-intensity and observation labels. */
export function KernelLegendDetails({
  labels,
}: Readonly<{ labels: Input["labels"] }>): ReactNode {
  return (
    <>
      <FitText
        fit={{ slotId: "labels.intensity", fieldPath: ["labels", "intensity"] }}
        text={labels.intensity}
        x={610}
        y={182}
        width={310}
        fontSize={14}
        maxLines={3}
        normalizeWhitespace
        breakLongWords
      />
      <FitText
        fit={{ slotId: "labels.unit", fieldPath: ["labels", "unit"] }}
        text={labels.unit}
        x={610}
        y={260}
        width={310}
        fontSize={12}
        maxLines={3}
        normalizeWhitespace
        breakLongWords
      />
      <FitText
        fit={{ slotId: "labels.points", fieldPath: ["labels", "points"] }}
        text={labels.points}
        x={610}
        y={365}
        width={310}
        fontSize={12}
        maxLines={3}
        normalizeWhitespace
        breakLongWords
      />
    </>
  );
}
