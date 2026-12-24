import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./ReferralReturnAcknowledgement.schema";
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
};

const TOP = 74;
const HEADING = { y: 95, bottom: 138, fontSize: 16, maxLines: 3 } as const;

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

/** One service of `ReferralServices`, its area under its own heading. */
export function ReferralService({
  name,
  place: { field, left, right, textX, textWidth },
  bottom,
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
          d: `M${left} ${HEADING.bottom} V${TOP} H${right} V${HEADING.bottom}`,
        }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
        strokeWidth={Math.min(scales.stroke(tokens.stroke.hairline), 3)}
      />
      <LabelInRoom
        {...HEADING}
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
