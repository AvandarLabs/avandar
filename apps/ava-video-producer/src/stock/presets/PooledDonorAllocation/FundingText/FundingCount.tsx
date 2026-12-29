import { getLetterSpacingFromTypeStyle } from "../../../graphics-common/getLetterSpacingFromTypeStyle";
import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { MeasuredSvgTextFit } from "../../../graphics-common/MeasuredSvgText";
import type { ReactNode } from "react";

/** The type step of a count, and the largest one there is room for. */
const STEP = "4xl";
const LARGEST = 25.5;
/** The widest space between two figures, in canvas units. */
const WIDEST_SPACING = 10;

/** How far figures reach over their baseline, by type size. */
const FIGURE_RISE = 0.72;

type Props = {
  numCredits: number;
  x: number;
  /** The height that the figures are in the middle of. */
  middle: number;
  anchor: "start" | "end";
  color: string;
  fit: MeasuredSvgTextFit;
  /** The `data-*` name and value that tell what is counted. */
  data: Record<`data-${string}`, string | number>;
};

/** How many credits are in one place right now. */
export function FundingCount({
  numCredits,
  x,
  middle,
  anchor,
  color,
  fit,
  data,
}: Readonly<Props>): ReactNode {
  const style = GraphicThemeHooks.useGraphicTokens().text.graphic.value;
  const fontSize = Math.min(
    LARGEST,
    GraphicThemeHooks.useGraphicFontSize(STEP),
  );
  const spacing = getLetterSpacingFromTypeStyle({ style, fontSize });
  const letterSpacing =
    spacing === undefined ? undefined : Math.min(WIDEST_SPACING, spacing);
  return (
    <MeasuredSvgText
      role="value"
      fit={fit}
      nativePresentation={{ letterSpacing }}
    >
      <text
        {...data}
        x={x}
        y={middle + (FIGURE_RISE * fontSize) / 2}
        textAnchor={anchor}
        fill={color}
        fontSize={fontSize}
        fontFamily={style.fontFamily}
        fontWeight={style.fontWeight}
        letterSpacing={letterSpacing}
      >
        {numCredits}
      </text>
    </MeasuredSvgText>
  );
}
