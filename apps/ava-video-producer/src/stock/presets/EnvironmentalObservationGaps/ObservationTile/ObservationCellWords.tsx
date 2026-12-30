import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useCellWordRooms } from "./useCellWordRooms";
import type { Input } from "../EnvironmentalObservationGaps.schema";
import type { ObservationLayoutCell } from "../makeObservationLayoutFromInput";
import type { ReactNode } from "react";

type Props = {
  cells: readonly ObservationLayoutCell[];
  metric: Input["metric"];
};

/** The name of each cell and its reading, or a sign that it has none. */
export function ObservationCellWords({
  cells,
  metric,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const stacks = useCellWordRooms({ cells, unit: metric.unit });
  return cells.map(({ id, x, y: top, width, height }, index) => {
    const boxFit = {
      container: { left: x, top, width, height, stroke: 0.5, radius: 0 },
      unsupportedGeometry: sketch.box.roughness
        ? ("rough-box" as const)
        : undefined,
    };
    return (["label", "value"] as const).map((field, row) => {
      const fit = {
        slotId: `cells.${index}.${field}`,
        fieldPath: ["cells", index, field],
        ...boxFit,
      };
      const { room, text } = stacks[index][row];
      return <LabelInRoom key={`${id}:${field}`} {...{ ...room, text, fit }} />;
    });
  });
}
