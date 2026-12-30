import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CLASS_BREAK_USUAL_SIZE, RULER } from "../classBreakPlaces.constants";
import { KEY_ENTRY } from "./useAreKeyLabelsFitting";
import type { ReactNode } from "react";

type Props = {
  entry: { id: string; label: string; value: number; index: number };
  x: number;
  /** The baseline of the value. */
  y: number;
};

/** Half the height of digits, as a share of the type size. */
const HALF_DIGIT = 0.36;
const fontSize = CLASS_BREAK_USUAL_SIZE.label;
const { inset, width, value: valueRoom, name } = KEY_ENTRY;

/** A point of the ruler with its value and the name of its zone. */
export function RulerKeyEntry({
  entry: { id, label, value, index },
  x,
  y,
}: Readonly<Props>): ReactNode {
  const { text } = GraphicThemeHooks.useGraphicTokens().color;
  const column = { x: x + inset, width, fontSize };
  return (
    <g data-value-key={id}>
      <circle
        cx={x + RULER.pointRadius}
        cy={y - HALF_DIGIT * fontSize}
        r={RULER.pointRadius}
        fill={text}
      />
      <LabelInRoom
        {...column}
        text={String(value)}
        y={y + valueRoom.rise}
        bottom={y + valueRoom.depth}
        maxLines={valueRoom.maxLines}
        fit={{
          slotId: `ruler.${index}.value`,
          fieldPath: ["zones", index, "value"],
        }}
      />
      <LabelInRoom
        {...column}
        text={label}
        y={y + name.rise}
        bottom={y + name.depth}
        maxLines={name.maxLines}
        fit={{
          slotId: `ruler.${index}.label`,
          fieldPath: ["zones", index, "label"],
        }}
      />
    </g>
  );
}
