import { SketchedShape } from "../../primitives/SketchedShape";
import { ReunionCheckedLabel } from "./ReunionCheckedLabel";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  halfWidth: number;
  meetingLabel?: string;
};

/** Renders the meeting place and label in authored paint order. */
export function MeetingPlaceAndLabel(options: Readonly<Props>): ReactNode {
  return (
    <>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M70 405 H890 M${480 - options.halfWidth} 340 V405 M${480 + options.halfWidth} 340 V405 M${470 - options.halfWidth} 340 L480 310 L${490 + options.halfWidth} 340`,
        }}
        profile={options.tokens.sketch.shape}
        fill="none"
        stroke={options.tokens.color.line}
        strokeWidth={options.scales.stroke(options.tokens.stroke.default)}
      />
      <ReunionCheckedLabel slotId="meetingLabel" text={options.meetingLabel} />
    </>
  );
}
