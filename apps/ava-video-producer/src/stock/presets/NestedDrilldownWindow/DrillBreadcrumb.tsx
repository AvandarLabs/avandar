import { FitText } from "../../primitives/FitText/FitText";
import { DrillBreadcrumbLevel } from "./DrillBreadcrumbLevel";
import type { Input } from "./NestedDrilldownWindow.schema";
import type { ReactNode } from "react";
/** Inputs for DrillBreadcrumb. */
type Props = { input: Input };
/** The root and only the supplied selections remain readable at fixed sizes. */
export function DrillBreadcrumb({ input }: Readonly<Props>): ReactNode {
  return (
    <g>
      <FitText
        fit={{ slotId: "labels.root", fieldPath: ["labels", "root"] }}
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
        const level = index === 0 ? "parent" : "child";
        return (
          <DrillBreadcrumbLevel
            key={level}
            value={value}
            index={index}
            hasNextLevel={index + 1 < input.selectionPath.length}
          />
        );
      })}
    </g>
  );
}
