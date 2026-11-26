import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { CoordinationKeyDataAttribute } from "./GenericCoordinationKey";
import type { ReactNode } from "react";

type Props = {
  text: string;
  x: number;
  y: number;
  fill: string;
  dataAttribute: CoordinationKeyDataAttribute;
  dataValue?: string;
  data: Readonly<ResolvedTypeStyle>;
};

/** Paints one raw Classic coordination key preserving exact attribute order. */
export function ClassicCoordinationKey({
  text,
  x,
  y,
  fill,
  dataAttribute,
  dataValue,
  data,
}: Readonly<Props>): ReactNode {
  const dataProps = { [`data-${dataAttribute}`]: dataValue ?? true };
  if (dataAttribute === "team-key") {
    return (
      <text
        {...dataProps}
        x={x}
        y={y}
        fontFamily={data.fontFamily}
        fontWeight={data.fontWeight}
        fontSize={data.fontSize}
        textAnchor="middle"
        fill={fill}
      >
        {text}
      </text>
    );
  }
  return (
    <text
      {...dataProps}
      x={x}
      y={y}
      textAnchor="middle"
      fontFamily={data.fontFamily}
      fontWeight={data.fontWeight}
      fontSize={data.fontSize}
      fill={fill}
    >
      {text}
    </text>
  );
}
