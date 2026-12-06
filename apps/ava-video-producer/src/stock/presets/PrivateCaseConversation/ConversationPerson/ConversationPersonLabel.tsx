import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../PrivateCaseConversation.schema";
import type { ReactNode } from "react";

type Props = {
  person: Input["people"][number];
  index: number;
  isSupporter: boolean;
  travel: number;
  x: number;
};

/** Fits the person label in its room at each settled position. */
export function ConversationPersonLabel(options: Readonly<Props>): ReactNode {
  const { index, isSupporter, travel } = options;
  const radius = GraphicThemeHooks.useGraphicShapeScales().corner(20);
  const container = _getRoomAtRest(isSupporter, travel, radius);
  return (
    <LabelSlots
      fits={[
        {
          slotId: `people.${index}.label`,
          fieldPath: ["people", index, "label"],
          container,
        },
      ]}
      labels={[
        [
          options.person.label,
          options.x - 105,
          options.isSupporter ? 483 : 218,
          210,
          14,
          3,
        ],
      ]}
    />
  );
}

function _getRoomAtRest(isSupporter: boolean, travel: number, radius: number) {
  // The supporter's label crosses the open space between rooms in transit.
  if (isSupporter && travel > 0 && travel < 1) {
    return undefined;
  }
  const isWaiting = isSupporter && travel === 1;
  return {
    left: isWaiting ? 650 : 48,
    top: 150,
    width: isWaiting ? 262 : 550,
    height: 380,
    radius,
    stroke: 0.5,
  };
}
