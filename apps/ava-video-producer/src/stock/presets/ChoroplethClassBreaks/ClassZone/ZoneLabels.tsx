import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../ChoroplethClassBreaks.schema";
import type { ReactNode } from "react";

type ParentProps = {
  zone: Input["zones"][number];
  index: number;
  threshold: number;
  frame: number;
  accent: string;
  noDataLabel: string;
};

type Props = {
  zone: Readonly<ParentProps>["zone"];
  noDataLabel: Readonly<ParentProps>["noDataLabel"];
  x: number;
  y: number;
  index: number;
  halfStroke: number;
};

/** Renders the zone labels in authored paint order. */
export function ZoneLabels(options: Readonly<Props>): ReactNode {
  const { x, y, index, halfStroke, zone, noDataLabel } = options;
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const unsupportedGeometry = sketch.box.roughness ? "rough-box" : undefined;
  const container = {
    left: x,
    top: y,
    width: 136,
    height: 140,
    stroke: halfStroke,
    radius: 0,
  };
  return (
    <LabelSlots
      fits={[
        {
          slotId: `zones.${index}.label`,
          fieldPath: ["zones", index, "label"],
          container,
          unsupportedGeometry,
        },
        {
          slotId: `zones.${index}.value`,
          fieldPath:
            zone.value === null ? ["noDataLabel"] : ["zones", index, "value"],
          container,
          unsupportedGeometry,
        },
      ]}
      labels={[
        [zone.label, x + 10, y + 23, 116, 12, 3],
        [
          zone.value === null ? noDataLabel : String(zone.value),
          x + 10,
          y + 80,
          116,
          12,
          4,
        ],
      ]}
    />
  );
}
