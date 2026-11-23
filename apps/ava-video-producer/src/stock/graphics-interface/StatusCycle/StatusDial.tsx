import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { ChartText } from "../../graphics-charts/ChartText";
import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { SketchedShape } from "../../primitives/SketchedShape";
import { DIAL_FILL_ALPHA } from "./StatusCycle.constants";
import type { Drawing } from "./StatusCycle.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the status dial layer for StatusCycle. */
export function StatusDial(props: Readonly<Props>): ReactNode {
  return (
    <>
      <ChartText
        slot={getChartSlot(props.textSlots, "displayCopy.runStatus")}
        role="footnote"
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["status-cycle"].runStatus,
        })}
      </ChartText>
      <SketchedShape
        shape={{ kind: "circle", cx: 267, cy: 281, r: 42 }}
        profile={props.sketch.shape}
        fill={props.accent}
        fillOpacity={props.shapes.wash(DIAL_FILL_ALPHA)}
        stroke={props.color.line}
        strokeWidth={props.shapes.stroke(props.stroke.outline)}
      />
    </>
  );
}
