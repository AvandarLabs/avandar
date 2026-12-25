import { FitText } from "../../../primitives/FitText/FitText";
import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { ReactNode } from "react";

type Props = { input: Input; isAgreed: boolean };

/** Where the header and the name of the community group are set. */
const HEADER = { x: 50, y: 60, width: 860, maxLines: 2, bottom: 100 } as const;
const GROUP = { x: 340, y: 530, width: 580, maxLines: 2, bottom: 562 } as const;
const SCENARIO = {
  x: 40,
  y: 579,
  width: 880,
  maxLines: 2,
  bottom: 598,
} as const;

/** Names the plan that is on the table, who takes part, and the scenario. */
export function PlanCopy({
  input: { planLabels, communityLabel, scenarioCaption },
  isAgreed,
}: Readonly<Props>): ReactNode {
  const plan = isAgreed ? "agreed" : "initial";
  const headerType = useRoomyType({
    step: "md",
    rooms: [planLabels.initial, planLabels.agreed].map((text) => {
      return { text, ...HEADER };
    }),
  });
  const groupType = useRoomyType({
    step: "xs",
    rooms: [{ text: communityLabel, ...GROUP }],
  });
  const scenarioType = useRoomyType({
    step: "3xs",
    rooms: [{ text: scenarioCaption, ...SCENARIO }],
  });
  return (
    <g>
      <RoomyLabel
        text={planLabels[plan]}
        fit={{ slotId: `planLabels.${plan}`, fieldPath: ["planLabels", plan] }}
        {...HEADER}
        type={headerType}
      />
      <RoomyLabel
        text={communityLabel}
        fit={{ slotId: "communityLabel", fieldPath: ["communityLabel"] }}
        {...GROUP}
        type={groupType}
      />
      <FitText
        text={scenarioCaption}
        fit={{ slotId: "scenarioCaption", fieldPath: ["scenarioCaption"] }}
        {...SCENARIO}
        y={SCENARIO.y + scenarioType.drop}
        fontSize={scenarioType.fontSize}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
