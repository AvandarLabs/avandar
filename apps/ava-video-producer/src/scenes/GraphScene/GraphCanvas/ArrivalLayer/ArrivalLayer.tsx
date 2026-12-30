import { PacketArrivals } from "../../ringed/PacketArrivals";
import css from "./ArrivalLayer.module.css";
import type { GraphLayerProps } from "../GraphCanvas.types";
import type { ReactNode } from "react";

/** What a graph with ringed packets draws over its cards. */
export function ArrivalLayer({
  size,
  ...content
}: Readonly<GraphLayerProps>): ReactNode {
  const { ringed, spacing, tokens } = content;
  if (!ringed) {
    return null;
  }
  return (
    <svg aria-hidden="true" {...size} className={css.arrivalLayer}>
      <PacketArrivals
        {...content}
        ringed={ringed}
        sketch={tokens.sketch.shape}
        cardPadding={Number.parseFloat(spacing.xs)}
      />
    </svg>
  );
}
