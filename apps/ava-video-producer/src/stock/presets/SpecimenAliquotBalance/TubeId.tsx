import { FitText } from "../../primitives/FitText/FitText";
import type { Input } from "./SpecimenAliquotBalance.schema";
import type { ReactNode } from "react";

type Props = {
  tube: Input["parent"];
  x: number;
  fieldPath: ReadonlyArray<string | number>;
  slotPrefix: string;
  color: string;
};

/** Fits and paints the visible source identifier for an aliquot tube. */
export function TubeId({
  tube,
  x,
  fieldPath,
  slotPrefix,
  color,
}: Readonly<Props>): ReactNode {
  return (
    <FitText
      text={tube.id}
      fit={{ slotId: `${slotPrefix}.id`, fieldPath: [...fieldPath, "id"] }}
      x={x - 55}
      y={435}
      width={110}
      fontSize={12}
      maxLines={3}
      breakLongWords
      normalizeWhitespace
      color={color}
    />
  );
}
