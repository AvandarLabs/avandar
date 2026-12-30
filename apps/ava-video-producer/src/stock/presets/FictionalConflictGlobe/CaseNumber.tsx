import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CaseNumberBox } from "./CaseNumberBox";
import { CHIP_SIZE } from "./getChipSides";
import type { ReactNode } from "react";

type Props = {
  /** The place of the case in the list. */
  index: number;
  x: number;
  y: number;
  color: string;
  strokeColor: string;
  /** Tells the number on the globe from the one in the list. */
  slot: "chip" | "ordinal";
  /** How strongly its case is accented, from 0 to 1. */
  accent: number;
  id: string;
};

const DIGIT = { width: CHIP_SIZE - 2, fontSize: 12, maxLines: 1 } as const;

/** The number of a case in its box, the same on the globe and in the list. */
export function CaseNumber({
  index,
  x,
  y,
  color,
  strokeColor,
  slot,
  accent,
  id,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = Math.min(scales.stroke(tokens.stroke.hairline), 2);
  return (
    <>
      <CaseNumberBox
        {...{ x, y, strokeWidth }}
        fill={tokens.color.ground}
        stroke={strokeColor}
      />
      <LabelInRoom
        {...DIGIT}
        text={String(index + 1)}
        fit={{
          slotId: `incidents.${index}.${slot}`,
          fieldPath: ["incidents", index],
        }}
        {...{ x, color }}
        y={y + 4.5}
        bottom={y + CHIP_SIZE / 2}
        anchor="middle"
      />
      {accent > 0 ? (
        <g data-accented={id} opacity={accent}>
          <CaseNumberBox
            {...{ x, y }}
            strokeWidth={strokeWidth + 1}
            fill="none"
            stroke={tokens.color.highlight}
          />
        </g>
      ) : undefined}
    </>
  );
}
