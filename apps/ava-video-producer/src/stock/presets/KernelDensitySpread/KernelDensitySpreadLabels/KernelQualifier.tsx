import { FitText } from "../../../primitives/FitText/FitText";
import type { ReactNode } from "react";

/** Identifies the limits of the modeled intensity. */
export function KernelQualifier({
  qualifier,
}: Readonly<{ qualifier: string }>): ReactNode {
  return (
    <FitText
      text={qualifier}
      x={610}
      y={470}
      width={310}
      fontSize={12}
      maxLines={4}
      normalizeWhitespace
      breakLongWords
      fit={{
        slotId: "displayCopy.qualifier",
        fieldPath: ["displayCopy", "qualifier"],
      }}
    />
  );
}
