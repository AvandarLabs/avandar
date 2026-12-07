import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCapacityFromFloorTiles } from "./getCapacityFromFloorTiles";
import type { Input } from "./ShelterUsableAreaCapacity.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/**
 * Usable-area labels appear after the tiles have cleared their travel region.
 */
export function UsableMeasures({ input, frame }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { usable } = getCapacityFromFloorTiles(input);
  return (
    <g data-usable-measures="" opacity={motion.reveal(frame, 108)}>
      <LabelSlots
        fits={[
          { slotId: "copy.usable", fieldPath: ["copy", "usable"] },
          { slotId: "usableArea", fieldPath: ["areaPerTile"] },
          { slotId: "copy.benchmark", fieldPath: ["copy", "benchmark"] },
          {
            slotId: "illustrativeAreaPerPlace",
            fieldPath: ["illustrativeAreaPerPlace"],
          },
          { slotId: "copy.areaUnit", fieldPath: ["copy", "areaUnit"] },
        ]}
        labels={[
          [input.copy.usable, 60, 350, 330, 12, 3],
          [String(usable), 410, 350, 70, 14, 1],
          [input.copy.benchmark, 60, 445, 380, 12, 3],
          [String(input.illustrativeAreaPerPlace), 60, 498, 350, 16, 1],
          [input.copy.areaUnit, 60, 535, 380, 12, 3],
        ]}
      />
    </g>
  );
}
