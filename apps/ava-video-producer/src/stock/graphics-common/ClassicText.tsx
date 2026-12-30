import { getLetterSpacingFromTypeStyle } from "./getLetterSpacingFromTypeStyle";
import type { ResolvedTypeStyle } from "../../videoTheme/videoTheme.types";
import type { CSSProperties, ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  children: ReactNode;
  style: ResolvedTypeStyle;
  fontSize: number;
  fontFamily: string;
  filter?: string;
  fill?: string;
  anchor: "start" | "middle" | "end";
};
function _textStyle(style: ResolvedTypeStyle): CSSProperties | undefined {
  return !style.textTransform && !style.fontVariantNumeric
    ? undefined
    : {
        textTransform: style.textTransform,
        fontVariantNumeric: style.fontVariantNumeric,
      };
}
/** Frozen classic raw SVG text attributes and child content. */
export function ClassicText({
  x,
  y,
  children,
  style,
  fontSize,
  fontFamily,
  filter,
  fill,
  anchor,
}: Readonly<Props>): ReactNode {
  return (
    <text
      x={x}
      y={y}
      filter={filter}
      fill={fill ?? style.color}
      fillOpacity={style.alpha < 1 ? style.alpha : undefined}
      fontSize={fontSize}
      fontWeight={style.fontWeight}
      textAnchor={anchor}
      fontFamily={fontFamily}
      letterSpacing={getLetterSpacingFromTypeStyle({ style, fontSize })}
      stroke={style.strokeWidth ? (fill ?? style.color) : undefined}
      strokeWidth={style.strokeWidth}
      paintOrder={style.strokeWidth ? "stroke" : undefined}
      style={_textStyle(style)}
    >
      {children}
    </text>
  );
}
