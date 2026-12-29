import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useSlotOutline } from "./useSlotOutline";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  box: { left: number; top: number; width: number; height: number };
  /** The place that waits for food. Leave it out once food is there. */
  well?: { x: number; y: number; radius: number };
  isMissing: boolean;
};

/** A slot of a tray and, as long as nothing is on it, the place for food. */
export function EmptySlot({
  accent,
  box: { left, top, width, height },
  well,
  isMissing,
}: Readonly<Props>): ReactNode {
  const { color, corner, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const outline = useSlotOutline({ accent, isMissing });
  return (
    <>
      <SteadyRect
        {...{ x: left, y: top, width, height, ...outline }}
        rx={Math.min(scales.corner(corner.cell), height / 2)}
        fill={color.surface}
      />
      {well ? (
        <g data-empty-slot="true">
          <SteadyShape
            shape={{ kind: "circle", cx: well.x, cy: well.y, r: well.radius }}
            profile={sketch.shape}
            {...outline}
          />
        </g>
      ) : undefined}
    </>
  );
}
