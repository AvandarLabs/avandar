import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { SketchedShape } from "../../primitives/SketchedShape";
import { DIAL_FILL_ALPHA } from "./StatusCycle.constants";
import { useStatusPanelFit } from "./useStatusPanelFit";
import type { Drawing } from "./StatusCycle.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the status dial layer for StatusCycle. */
export function StatusDial({
  sketch,
  accent,
  shapes,
  color,
  stroke,
}: Readonly<
  Pick<Props, "sketch" | "accent" | "shapes" | "color" | "stroke">
>): ReactNode {
  const panelFit = useStatusPanelFit();
  return (
    <>
      <Text
        role="footnote"
        x={212}
        y={201}
        fit={{
          slotId: "displayCopy.runStatus",
          fieldPath: ["displayCopy", "runStatus"],
          ...panelFit,
        }}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["status-cycle"].runStatus,
        })}
      </Text>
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
