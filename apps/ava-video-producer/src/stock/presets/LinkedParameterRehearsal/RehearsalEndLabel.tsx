import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  END_LABEL,
  END_ROOM,
  getRiseFromLabel,
} from "./getLongRuleDyFromOutput";
import { RULER } from "./rehearsalLayout.constants";
import type { LanePath } from "./RehearsalReadout";
import type { ReactNode } from "react";

type Props = {
  end: "min" | "max";
  value: number;
  /** The ruler's own height on the stage. */
  y: number;
  lane: LanePath;
};

/** Over the source's ruler, where no coupling comes by. */
const OVER = { last: -16, bottom: -12 };

/** The number at one end of a ruler. */
export function RehearsalEndLabel({
  end,
  value,
  y,
  lane,
}: Readonly<Props>): ReactNode {
  const { color, text: type } = GraphicThemeHooks.useGraphicTokens();
  const text = String(value);
  const role = type.graphic.data;
  const room =
    lane[0] === "source"
      ? {
          y:
            y +
            OVER.last -
            (getRiseFromLabel({ role, text, ...END_LABEL }) ?? 0),
          bottom: y + OVER.bottom,
        }
      : { y: y + END_ROOM.y, bottom: y + END_ROOM.bottom };
  return (
    <LabelInRoom
      text={text}
      fit={{ slotId: [...lane, end].join("."), fieldPath: [...lane, end] }}
      x={end === "min" ? RULER.left : RULER.right}
      anchor={end === "min" ? "start" : "end"}
      {...room}
      {...END_LABEL}
      color={color.textMuted}
    />
  );
}
