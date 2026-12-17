import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./BoundaryRegroupingEffect.schema";
import type { ReactNode } from "react";

type Props = {
  cell: Input["cells"][number];
  index: number;
  x: number;
  y: number;
  ownCell: StockTextRectangle;
};

/** Places the authored count pair inside its atomic cell. */
export function AtomicCellValues({
  cell,
  index,
  x,
  y,
  ownCell,
}: Readonly<Props>): ReactNode {
  return (
    <LabelSlots
      fits={[
        {
          slotId: `cells.${index}.values`,
          fieldPath: ["cells", index, "records"],
          bounds: ownCell,
        },
      ]}
      labels={[
        [`${cell.records} / ${cell.population}`, x + 10, y + 90, 100, 12, 1],
      ]}
    />
  );
}
