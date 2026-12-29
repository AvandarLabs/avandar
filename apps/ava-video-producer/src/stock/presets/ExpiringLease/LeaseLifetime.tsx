import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./ExpiringLease.schema";
import type { ReactNode } from "react";

type Props = { lifetime: Input["lifetime"] };

// Keep the total on the same baseline as its unit and clear of the route.
const LIFETIME_INK_TOP = 134;
const NUMBER_ASCENT_RATIO = 0.84;

const UNIT = {
  x: 86,
  y: 151,
  width: 400,
  fontSize: 14 as const,
  maxLines: 2,
  breakLongWords: true,
  normalizeWhitespace: true,
} satisfies Pick<
  Parameters<typeof FitText>[0],
  | "x"
  | "y"
  | "width"
  | "fontSize"
  | "maxLines"
  | "breakLongWords"
  | "normalizeWhitespace"
>;
/** Draws the authored numeric lease lifetime and its fitted unit. */
export function LeaseLifetime({ lifetime }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const valueStyle = tokens.text.graphic.value;
  return (
    <g>
      <MeasuredSvgText
        role="value"
        fit={{ slotId: "lifetime.value", fieldPath: ["lifetime", "value"] }}
      >
        <text
          x={52}
          y={151}
          fontSize={Math.min(
            valueStyle.fontSize,
            (UNIT.y - LIFETIME_INK_TOP) / NUMBER_ASCENT_RATIO,
          )}
          fill={tokens.color.textMuted}
          fontFamily={valueStyle.fontFamily}
          fontWeight={valueStyle.fontWeight}
        >
          {lifetime.value}
        </text>
      </MeasuredSvgText>
      <FitText
        {...UNIT}
        text={lifetime.unit}
        fit={{ slotId: "lifetime.unit", fieldPath: ["lifetime", "unit"] }}
      />
    </g>
  );
}
