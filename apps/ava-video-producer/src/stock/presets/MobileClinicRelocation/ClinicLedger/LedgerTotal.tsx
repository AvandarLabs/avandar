import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

/** The fields of the input that hold the words next to a total. */
export type TotalName = "people" | "booked" | "unbooked" | "slots" | "open";

type Props = {
  name: TotalName;
  label: string;
  value: string;
  /** What is counted. */
  counts: "people" | "slots";
  /** The first baseline. */
  y: number;
  /** Whether it is a part of the total above it, and so stands further in. */
  isPart: boolean;
};

/** Where a total and a part of one stand: the figure, then its words. */
const PLACES = {
  total: { figure: { x: 50, textAnchor: "start" }, labelX: 98 },
  part: { figure: { x: 98, textAnchor: "end" }, labelX: 106 },
} as const;
/** Words on up to three lines, and the room under their first baseline. */
const LABEL = { right: 480, depth: 35, maxLines: 3 };
const LABEL_SIZE = 12;
/** The largest figure that stays clear of the words beside it. */
const LARGEST_SIZE = 18.5;

/** One figure with its words right beside it. */
export function LedgerTotal({
  name,
  label,
  value,
  counts,
  y,
  isPart,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.label;
  const { figure, labelX } = isPart ? PLACES.part : PLACES.total;
  return (
    <g>
      <MeasuredSvgText
        role="label"
        fit={{ slotId: `ledger.${name}.value`, fieldPath: [counts] }}
      >
        <text
          {...figure}
          y={y}
          fill={role.color}
          fontFamily={role.fontFamily}
          fontWeight={role.fontWeight}
          fontSize={Math.min(role.fontSize, LARGEST_SIZE)}
        >
          {value}
        </text>
      </MeasuredSvgText>
      <LabelInRoom
        text={label}
        x={labelX}
        y={y}
        width={LABEL.right - labelX}
        fontSize={LABEL_SIZE}
        maxLines={LABEL.maxLines}
        bottom={y + LABEL.depth}
        fit={{ slotId: `copy.${name}`, fieldPath: ["copy", name] }}
      />
    </g>
  );
}
