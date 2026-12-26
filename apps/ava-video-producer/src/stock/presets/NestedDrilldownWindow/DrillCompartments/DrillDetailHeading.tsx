import { FitText } from "../../../primitives/FitText/FitText";
import { useDrillDetailHeaderBounds } from "../useDrillDetailHeaderBounds";
import type { Input } from "../NestedDrilldownWindow.schema";
import type { ReactNode } from "react";

type Props = {
  text: string;
  opacity: number;
  selectionStyle: Input["selectionStyle"];
};

/** Renders the detail heading once parent selection opens. */
export function DrillDetailHeading({
  text,
  opacity,
  selectionStyle,
}: Readonly<Props>): ReactNode {
  const bounds = useDrillDetailHeaderBounds(selectionStyle);
  return (
    <g opacity={opacity}>
      <FitText
        fit={{
          slotId: "labels.detail",
          fieldPath: ["labels", "detail"],
          bounds,
        }}
        text={text}
        x={44}
        y={270}
        width={420}
        fontSize={14}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
