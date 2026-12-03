import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ScheduleCheckedLabel } from "./ScheduleCheckedLabel";
import type { ReactNode } from "react";

/** The authored result and deadline frame one fixed schedule endpoint. */
export function ScheduleBackdrop(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      <ScheduleCheckedLabel slotId="resultLabel" />
      <ScheduleCheckedLabel slotId="scheduleLabels.deadline" />
      <SketchedShape
        shape={{ kind: "path", d: "M920 225 V388 M912 225 H928" }}
        profile={tokens.sketch.shape}
        data-deadline-pin="true"
        stroke={tokens.color.text}
        strokeWidth={scales.stroke(tokens.stroke.default)}
      />
      <SketchedShape
        shape={{ kind: "path", d: "M40 378 V388 H920" }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={tokens.color.line}
        strokeWidth={scales.stroke(tokens.stroke.default)}
      />
    </g>
  );
}
