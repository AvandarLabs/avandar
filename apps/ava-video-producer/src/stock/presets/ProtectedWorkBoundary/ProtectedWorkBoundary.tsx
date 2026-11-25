import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BoundaryRequest } from "./BoundaryRequest/BoundaryRequest";
import { BoundaryWorker } from "./BoundaryWorker";
import { getProtectedWorkBoundaryTextSlots } from "./getProtectedWorkBoundaryTextSlots/getProtectedWorkBoundaryTextSlots";
import { ProtectedBoundaryPattern } from "./ProtectedBoundaryPattern";
import { ProtectedSlot } from "./ProtectedSlot";
import { useProtectedWorkBoundaryPresentation } from "./useProtectedWorkBoundaryPresentation";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ProtectedWorkBoundary.schema";
import type { ReactNode } from "react";
/** Frame-driven finite schedule and authored request disposition. */
export type Props = GraphicProps & { input: Input };
/** Preserves existing commitments while a worker moves the incoming request. */
export function ProtectedWorkBoundary(props: Readonly<Props>): ReactNode {
  const presentation = useProtectedWorkBoundaryPresentation(props);
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getProtectedWorkBoundaryTextSlots({
    input: props.input,
    theme,
  });

  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <ProtectedBoundaryPattern {...presentation} />
        <CheckedLabels
          slots={slots}
          ids={["labels.unit", "labels.example", "labels.protected"]}
        />
        <BoundaryWorker
          frame={props.frame}
          input={props.input}
          accent={props.accent}
        />
        {props.input.slots.map((slot, index) => {
          return (
            <ProtectedSlot
              key={slot.id}
              slot={slot}
              index={index}
              frame={props.frame}
              input={props.input}
              accent={props.accent}
              id={props.id}
            />
          );
        })}
        <BoundaryRequest
          frame={props.frame}
          input={props.input}
          accent={props.accent}
        />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
