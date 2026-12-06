import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CaseKey } from "./CaseKey/CaseKey";
import type { getCasePositionsFromInput } from "./getCasePositionsFromInput";
import type { ReactNode } from "react";

type Props = {
  position: ReturnType<typeof getCasePositionsFromInput>[number];
  frame: number;
  accent: string;
};
/**
 * A stable coordinate and visible roster key keep coincident records distinct.
 */
export function CasePin(props: Readonly<Props>): ReactNode {
  const { position, frame, accent } = props;
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { record, index, mapX, mapY, isInvestigated, isFocused } = position;
  return (
    <g>
      <SketchedShape
        shape={{ kind: "path", d: `M${mapX} ${mapY} L628 ${154 + index * 26}` }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.inactive}
        strokeOpacity={atomic.opacity["16"]}
      />
      <circle
        data-map-case={record.id}
        cx={mapX}
        cy={mapY}
        r={4}
        fill={isInvestigated ? accent : tokens.color.inactive}
      />
      <SketchedShape
        shape={{ kind: "circle", cx: mapX, cy: mapY, r: 8 }}
        profile={tokens.sketch.shape}
        data-focused-case={record.id}
        data-is-focused={isFocused}
        fill="none"
        stroke={tokens.color.highlight}
        opacity={isFocused ? motion.ramp(frame, 90, motion.hero) : 0}
      />
      <CaseKey position={position} frame={frame} accent={accent} />
      <LabelSlots
        fits={[
          {
            slotId: `cases.${index}.label`,
            fieldPath: ["cases", index, "label"],
          },
        ]}
        labels={[[record.label, 660, 158 + index * 26, 282, 12, 1]]}
      />
    </g>
  );
}
