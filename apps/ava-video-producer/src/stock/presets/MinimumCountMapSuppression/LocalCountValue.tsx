import { FitText } from "../../primitives/FitText/FitText";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  count: number;
  x: number;
  y: number;
  index: number;
  container: TextFitContainer;
};
/**
 * Analytical numerical copy stays readable independently of public suppression.
 */
export function LocalCountValue({
  count: numRecords,
  x,
  y,
  index,
  container,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <FitText
        fit={{
          slotId: `cells.${index}.local.count`,
          fieldPath: ["cells", index, "count"],
          container,
        }}
        text={String(numRecords)}
        x={x + 85}
        y={y + 78}
        width={80}
        fontSize={20}
        maxLines={1}
        anchor="middle"
      />
      <rect
        data-local-count={numRecords}
        x={x + 60}
        y={y + 58}
        width={50}
        height={28}
        fill="none"
      />
    </g>
  );
}
