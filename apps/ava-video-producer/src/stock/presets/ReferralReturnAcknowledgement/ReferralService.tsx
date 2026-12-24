import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { REFERRAL_ROOMS } from "./referralRooms.constants";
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
  }>;
  /** Where its area ends. */
  bottom: number;
  type: ThemedType;
};

const TOP = 74;
const HEADING = REFERRAL_ROOMS.heading;

/** The room inside the outline of a heading. */
function _getHeadingBounds({
  left,
  right,
}: Readonly<{ left: number; right: number }>) {
  return {
    x: left + 0.5,
    y: TOP + 0.5,
    width: right - left - 1,
    height: HEADING.bottom - TOP - 0.5,
  };
}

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
  place: { field, left, right, textX, textWidth },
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
      <LabelInRoom
        {...HEADING}
        y={HEADING.y + type.drop}
        fontSize={type.fontSize}
        text={name}
        fit={{
          slotId: `services.${field}`,
          fieldPath: ["services", field],
          bounds: _getHeadingBounds({ left, right }),
        }}
        x={textX}
        width={textWidth}
      />
    </g>
  );
}
