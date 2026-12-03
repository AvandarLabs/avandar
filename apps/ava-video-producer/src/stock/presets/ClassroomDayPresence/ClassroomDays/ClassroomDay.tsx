import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassroomDayPresenceCheckedLabel } from "../ClassroomDayPresenceCheckedLabel";
import { ClassroomDayPresenceCheckedText } from "../ClassroomDayPresenceCheckedText";
import type { ReactNode } from "react";

type Props = { index: number; isActive: boolean };

/** One numbered day over its rule, emphasised while it is the active day. */
export function ClassroomDay({ index, isActive }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      <ClassroomDayPresenceCheckedText
        slotId={`days.${index}.number`}
        role="secondary"
        fill={tokens.color.textMuted}
      >
        {index + 1}
      </ClassroomDayPresenceCheckedText>
      <ClassroomDayPresenceCheckedLabel slotId={`days.${index}.label`} />
      <SketchedShape
        shape={{
          kind: "path",
          d: `M ${32 + index * 310} 90 H ${308 + index * 310}`,
        }}
        profile={tokens.sketch.shape}
        stroke={isActive ? tokens.color.accentAlt : tokens.color.line}
        strokeWidth={scales.stroke(
          isActive ? tokens.stroke.emphasis : tokens.stroke.hairline,
        )}
      />
    </g>
  );
}
