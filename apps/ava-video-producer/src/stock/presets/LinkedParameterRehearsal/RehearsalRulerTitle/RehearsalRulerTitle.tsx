import { FitText } from "../../../primitives/FitText/FitText";
import type { ReactNode } from "react";

type Props = {
  label: string;
  y: number;
  lane: readonly ["source"] | readonly ["outputs", number];
};

/** Identifies the source or output lane beside its ruler. */
export function RehearsalRulerTitle({
  label,
  y,
  lane,
}: Readonly<Props>): ReactNode {
  return (
    <FitText
      text={label}
      fit={{
        slotId: [...lane, "label"].join("."),
        fieldPath: [...lane, "label"],
      }}
      x={64}
      y={y - 14}
      width={270}
      fontSize={14}
      maxLines={3}
      breakLongWords
      normalizeWhitespace
    />
  );
}
