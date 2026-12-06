import { FitText } from "../../../primitives/FitText/FitText";
import { KernelLegendDetails } from "./KernelLegendDetails";
import { KernelQualifier } from "./KernelQualifier";
import { KernelRadius } from "./KernelRadius";
import type { Input } from "../KernelDensitySpread.schema";
import type { ReactNode } from "react";

type Props = { input: Input; radius: number; qualifier: string };

/** Paints labels and the current modeled radius in the legend column. */
export function KernelDensitySpreadLabels({
  input,
  radius,
  qualifier,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <FitText
        text={input.labels.radius}
        x={610}
        y={48}
        width={310}
        fontSize={16}
        maxLines={3}
        normalizeWhitespace
        breakLongWords
        fit={{ slotId: "labels.radius", fieldPath: ["labels", "radius"] }}
      />
      <KernelRadius input={input} radius={radius} />
      <KernelLegendDetails labels={input.labels} />
      <KernelQualifier qualifier={qualifier} />
    </g>
  );
}
