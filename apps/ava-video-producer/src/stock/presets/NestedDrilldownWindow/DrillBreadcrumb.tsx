import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { DrillBreadcrumbLevel } from "./DrillBreadcrumbLevel";
import type { Input } from "./NestedDrilldownWindow.schema";
import type { ReactNode } from "react";

/** Inputs for DrillBreadcrumb. */
type Props = { input: Input };

/** The root and only the supplied selections remain readable at fixed sizes. */
export function DrillBreadcrumb({ input }: Readonly<Props>): ReactNode {
  const rootSlot = useStockWrappedTextSlot("labels.root");
  return (
    <g>
      <FitText
        slotContext={rootSlot}
        text={input.labels.root}
        x={44}
        y={108}
        width={330}
        fontSize={14}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
      />
      {input.selectionPath.map((value, index) => {
        return (
          // prettier-ignore
          // Ordered selectionPath levels represent dimension 0 and dimension 1
          // where identical group names across levels are valid distinct steps.
          // react-doctor-disable-next-line no-array-index-as-key
          <DrillBreadcrumbLevel key={index} value={value} index={index} />
        );
      })}
    </g>
  );
}
