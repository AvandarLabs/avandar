import { LockLiteral } from "./LockLiteral";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./OrderedLockAcquisition.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  operation: Input["operations"][number];
  index: number;
  y: number;
  atomic: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>["atomic"];
};

/** Optional original-order IDs remain at their authored row positions. */
export function LockOriginalOrder(props: Readonly<Props>): ReactNode {
  const { input, operation, index, y, atomic } = props;
  return input.showOriginalOrder ? (
    <g
      opacity={atomic.opacity["45"]}
      data-original-order={operation.requestedIds.join(",")}
    >
      {operation.requestedIds.map((resourceId, requestIndex) => {
        return (
          <LockLiteral
            fit={{
              slotId: `operations.${index}.original.${requestIndex}`,
              fieldPath: ["operations", index, "requestedIds", requestIndex],
            }}
            key={resourceId}
            value={resourceId}
            x={50}
            y={y + 100 + requestIndex * 26}
          />
        );
      })}
    </g>
  ) : null;
}
