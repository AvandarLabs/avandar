import { Card } from "../../../graphics-common/Card";
import { FitText } from "../../../primitives/FitText/FitText";
import type { TraversalRouteSummaryLayout } from "../getTraversalRouteSummaryLayout";
import type { ReactNode } from "react";

type Props = Readonly<{
  layout: TraversalRouteSummaryLayout & { kind: "card" };
  accent: string;
}>;
/** Draws the shared route card with its measured fixed-size wrapped slot. */
export function RouteSummaryCard({ layout, accent }: Props): ReactNode {
  const slot = layout.slot;
  return (
    <Card
      x={layout.x}
      y={layout.y}
      width={layout.width}
      height={layout.height}
      color={accent}
    >
      <FitText
        x={slot.x}
        y={slot.y}
        width={slot.width}
        fontSize={12}
        maxLines={4}
        text={slot.text}
        slotContext={slot}
      />
    </Card>
  );
}
