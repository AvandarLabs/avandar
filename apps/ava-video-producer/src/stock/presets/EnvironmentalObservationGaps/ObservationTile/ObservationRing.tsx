import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ObservationBadge } from "../ObservationBadge";
import type { ObservationContact } from "../makeObservationLayoutFromInput";
import type { ReactNode } from "react";

type Props = { contact: ObservationContact };

/** The numbered ring that a visit leaves on its place in a cell. */
export function ObservationRing({
  contact: { id, index, cell, x, y, radius },
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { x: left, y: top, width, height } = cell;
  const fit = {
    slotId: `fieldChecks.${index}.badge`,
    fieldPath: ["fieldChecks", index, "id"],
    container: { left, top, width, height, stroke: 0.5, radius: 0 },
    unsupportedGeometry: sketch.box.roughness
      ? ("rough-box" as const)
      : undefined,
  };
  return (
    <g data-ring={id}>
      <ObservationBadge
        {...{ x, y, radius, fit }}
        number={index + 1}
        checkId={id}
      />
    </g>
  );
}
