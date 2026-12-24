import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useNumberColor } from "../useNumberColor";
import { TAG_SIZE } from "./rosterPlaces.constants";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  number: number;
  /** The middle of the tag. */
  x: number;
  y: number;
  accent: string;
  fit: TextFitHint & { slotId: string };
};

/** The largest digit that a tag has room for. */
const LARGEST_SIZE = 16.5;
/** From the middle of a digit down to its baseline, by type size. */
const DIGIT_DROP = 0.36;

/** The number that a slot and the person who has it both carry. */
export function NumberTag({
  number,
  x,
  y,
  accent,
  fit,
}: Readonly<Props>): ReactNode {
  const { corner, text } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const color = useNumberColor(accent);
  const { value } = text.graphic;
  const fontSize = Math.min(value.fontSize, LARGEST_SIZE);
  return (
    <>
      <rect
        x={x - TAG_SIZE / 2}
        y={y - TAG_SIZE / 2}
        width={TAG_SIZE}
        height={TAG_SIZE}
        rx={scales.corner(corner.chip)}
        fill={accent}
      />
      <MeasuredSvgText role="value" fit={fit}>
        <text
          x={x}
          y={y + DIGIT_DROP * fontSize}
          fill={color}
          fontFamily={value.fontFamily}
          fontWeight={value.fontWeight}
          fontSize={fontSize}
          textAnchor="middle"
        >
          {number}
        </text>
      </MeasuredSvgText>
    </>
  );
}
