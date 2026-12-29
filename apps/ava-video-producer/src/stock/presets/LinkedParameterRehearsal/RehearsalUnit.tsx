import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { READOUTS } from "./rehearsalLayout.constants";
import type { LanePath } from "./RehearsalReadout";
import type { ReactNode } from "react";

type Props = {
  unit: string;
  /** The ruler's own height on the stage. */
  y: number;
  lane: LanePath;
};

/** Over the readout, level with the heading. */
const ROOM = { y: -14, bottom: 6 };
const TYPE = { ...READOUTS, fontSize: 12, maxLines: 2 } as const;

/** What a ruler counts in. */
export function RehearsalUnit({ unit, y, lane }: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  return (
    <LabelInRoom
      text={unit}
      fit={{
        slotId: [...lane, "unit"].join("."),
        fieldPath: [...lane, "unit"],
      }}
      y={y + ROOM.y}
      bottom={y + ROOM.bottom}
      {...TYPE}
      color={color.textMuted}
    />
  );
}
