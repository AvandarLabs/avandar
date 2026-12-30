import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useTagColors } from "../clinicColors/useTagColors";
import { ClinicFigure } from "../ClinicText/ClinicFigure";
import { CAPITAL_DROP } from "../ClinicText/clinicText.constants";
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

/** The number that a slot and the person who has it both carry. */
export function NumberTag({
  number,
  x,
  y,
  accent,
  fit,
}: Readonly<Props>): ReactNode {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const colors = useTagColors(accent);
  return (
    <>
      <rect
        x={x - TAG_SIZE / 2}
        y={y - TAG_SIZE / 2}
        width={TAG_SIZE}
        height={TAG_SIZE}
        rx={scales.corner(corner.chip)}
        fill={colors.tag}
      />
      <ClinicFigure
        {...{ x, fit }}
        text={String(number)}
        role="value"
        largest={LARGEST_SIZE}
        getY={(fontSize) => {
          return y + CAPITAL_DROP * fontSize;
        }}
        anchor="middle"
        color={colors.number}
      />
    </>
  );
}
