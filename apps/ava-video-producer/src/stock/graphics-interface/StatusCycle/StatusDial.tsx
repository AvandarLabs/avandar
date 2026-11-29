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
export function StatusDial({
  textSlots,
  sketch,
  accent,
  shapes,
  color,
  stroke,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <ChartText
        slot={getChartSlot(textSlots, "displayCopy.runStatus")}
        role="footnote"
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["status-cycle"].runStatus,
        })}
      </ChartText>
      <SketchedShape
        shape={{ kind: "circle", cx: 267, cy: 281, r: 42 }}
        profile={sketch.shape}
        fill={accent}
        fillOpacity={shapes.wash(DIAL_FILL_ALPHA)}
        stroke={color.line}
        strokeWidth={shapes.stroke(stroke.outline)}
      />
    </>
  );
}
