import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { LocalCountValue } from "./LocalCountValue";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./MinimumCountMapSuppression.schema";
import type { ReactNode } from "react";

type Props = {
  cell: Input["cells"][number];
  index: number;
  x: number;
  y: number;
  container: TextFitContainer;
  showLocalCounts: boolean;
};

/** Paints the label and optional local count inside their aggregate cell. */
export function LocalCellValues({
  cell,
  index,
  x,
  y,
  container,
  showLocalCounts,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <LabelSlots
        fits={[
          {
            slotId: `cells.${index}.local.label`,
            fieldPath: ["cells", index, "label"],
            container,
          },
        ]}
        labels={[[cell.label, x + 12, y + 20, 146, 12, 3]]}
      />
      {showLocalCounts && cell.count !== null ? (
        <LocalCountValue
          count={cell.count}
          x={x}
          y={y}
          index={index}
          container={container}
        />
      ) : undefined}
    </>
  );
}
