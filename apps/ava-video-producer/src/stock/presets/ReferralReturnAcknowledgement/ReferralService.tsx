import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ReferralLabel } from "./ReferralLabel";
import { REFERRAL_ROOMS } from "./referralRooms.constants";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ReferralReturnAcknowledgement.schema";
import type { ThemedType } from "./useThemedType";
import type { ReactNode } from "react";

type Props = {
  name: string;
  /** The sides of its area and the column of its name. */
  place: Readonly<{
    field: keyof Input["services"];
    left: number;
    right: number;
    textX: number;
    textWidth: number;
    /** The room inside the outline of its heading. */
    bounds: StockTextRectangle;
  }>;
  /** Where its area ends. */
  bottom: number;
  type: ThemedType;
};

const HEADING = REFERRAL_ROOMS.heading;
const { top: TOP } = HEADING;

/** Both sides of a heading and the line over it. */
function _getOutline({
  left,
  right,
}: Readonly<{ left: number; right: number }>): string {
  return `M${left} ${HEADING.bottom} V${TOP} H${right} V${HEADING.bottom}`;
}

/** One service of `ReferralServices`, its area under its own heading. */
export function ReferralService({
  name,
  place: { field, left, right, textX, textWidth, bounds },
  bottom,
  type,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      <g data-service-area={field}>
        <rect
          x={left}
          y={TOP}
          width={right - left}
          height={bottom - TOP}
          fill={tokens.color.surface}
          opacity={tokens.alpha.guide}
        />
      </g>
      <SteadyShape
        shape={{
          kind: "path",
          d: _getOutline({ left, right }),
        }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
        strokeWidth={Math.min(scales.stroke(tokens.stroke.hairline), 3)}
      />
      <ReferralLabel
        {...HEADING}
        y={HEADING.y + type.drop}
        fontSize={type.fontSize}
        text={name}
        fit={{
          slotId: `services.${field}`,
          fieldPath: ["services", field],
          bounds,
        }}
        x={textX}
        width={textWidth}
      />
    </g>
  );
}
