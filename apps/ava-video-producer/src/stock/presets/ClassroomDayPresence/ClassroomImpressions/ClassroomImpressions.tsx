import { propEq } from "@avandar/utils";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassroomDayPresenceCheckedText } from "../ClassroomDayPresenceCheckedText";
import { DayImpressionMark } from "./DayImpressionMark";
import type { Input } from "../ClassroomDayPresence.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  learnerId: string;
  learnerIndex: number;
  x: number;
  y: number;
  activeIndex: number;
};
/**
 * Circle, empty square and question diamond preserve each supplied day's
 * record.
 */
export function ClassroomImpressions({
  input,
  learnerId,
  learnerIndex,
  x,
  y,
  activeIndex,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  if (!input.showDayImpressions) {
    return undefined;
  }
  return (
    <g>
      {input.days.map((day, index) => {
        const record = day.records.find(propEq("learnerId", learnerId));
        const state = record ? record.state : "absent";
        const center = x - 40 + index * 40;
        return (
          <g
            key={day.id}
            data-day-impression={day.id}
            data-learner={learnerId}
            opacity={index <= activeIndex ? 1 : atomic.opacity["20"]}
          >
            <ClassroomDayPresenceCheckedText
              slotId={`learners.${learnerIndex}.impressions.${index}`}
              role="data"
              fill={tokens.color.textMuted}
            >
              {index + 1}
            </ClassroomDayPresenceCheckedText>
            <DayImpressionMark state={state} center={center} y={y} />
          </g>
        );
      })}
    </g>
  );
}
