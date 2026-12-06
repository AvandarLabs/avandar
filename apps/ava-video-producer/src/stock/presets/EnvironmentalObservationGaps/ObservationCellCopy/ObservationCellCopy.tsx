import { FitText } from "../../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../EnvironmentalObservationGaps.schema";
import type { ReactNode } from "react";

/** Data for Props. */
type PropsCell = { x: number; y: number; width: number; height: number };
type Props = {
  cell: Input["cells"][number] & PropsCell;
  index: number;
  value: (Input["cells"][number] & PropsCell)["value"];
};

function useCellBoxFit(cell: PropsCell) {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  // The tile moves the cell and its text by the same vertical offset.
  const container = {
    left: cell.x,
    top: cell.y,
    width: cell.width,
    height: cell.height,
    stroke: 0.5,
    radius: 0,
  };
  return {
    container,
    unsupportedGeometry: sketch.box.roughness
      ? ("rough-box" as const)
      : undefined,
  };
}

/** Displays the cell label and its literal observed or missing value. */
export function ObservationCellCopy({
  cell,
  value,
  index,
}: Readonly<Props>): ReactNode {
  const boxFit = useCellBoxFit(cell);
  return (
    <>
      <FitText
        fit={{
          slotId: `cells.${index}.label`,
          fieldPath: ["cells", index, "label"],
          ...boxFit,
        }}
        text={cell.label}
        x={cell.x + 10}
        y={cell.y + 14}
        width={cell.width - 20}
        fontSize={12}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
      />
      <FitText
        fit={{
          slotId: `cells.${index}.value`,
          fieldPath: ["cells", index, "value"],
          ...boxFit,
        }}
        text={value === null ? "?" : String(value)}
        x={cell.x + 10}
        y={cell.y + 58}
        width={cell.width - 20}
        fontSize={12}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
      />
    </>
  );
}
