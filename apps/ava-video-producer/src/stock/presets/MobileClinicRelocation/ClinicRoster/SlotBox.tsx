import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClinicShape } from "../ClinicShape";
import { useClinicLine } from "../useClinicLine";
import type { ReactNode } from "react";

type Props = {
  /** The middle of the box. */
  x: number;
  y: number;
  size: number;
  /** The accent color once the slot is taken. */
  accent?: string;
};

/** One appointment slot as an empty box, with a stronger line once taken. */
export function SlotBox({ x, y, size, accent }: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <ClinicShape
      shape={{
        kind: "rect",
        x: x - size / 2,
        y: y - size / 2,
        width: size,
        height: size,
      }}
      corner={scales.corner(corner.chip)}
      fill={color.surface}
      stroke={accent ?? color.inactive}
      strokeWidth={useClinicLine(accent ? "takenSlot" : "slot")}
    />
  );
}
