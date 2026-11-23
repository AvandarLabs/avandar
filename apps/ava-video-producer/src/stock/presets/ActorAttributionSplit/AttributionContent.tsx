import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AttributionActors } from "./AttributionActors/AttributionActors";
import { AttributionEvent } from "./AttributionEvent";
import { AttributionGeometry } from "./AttributionGeometry";
import { useAttributionTextSlots } from "./AttributionTextSlotsContext";
import type { Props } from "./ActorAttributionSplit";
import type { ReactNode } from "react";

/** Keeps historical shared-account records intact after account separation. */
export function AttributionContent({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const slots = useAttributionTextSlots();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      <CheckedLabels
        slots={slots}
        ids={[
          "copy.ledger",
          "copy.shared",
          "copy.individual",
          "copy.choice",
          "copy.historyLimit",
          "copy.example",
        ]}
      />
      <StockRect
        {...AttributionGeometry.ledger}
        rx={scales.corner(tokens.corner.card)}
        fill="none"
        stroke={tokens.color.line}
      />
      <AttributionActors frame={frame} input={input} accent={accent} />
      {input.events.map((event, index) => {
        return (
          <AttributionEvent
            key={event.id}
            frame={frame}
            input={input}
            event={event}
            index={index}
            accent={accent}
          />
        );
      })}
    </g>
  );
}
