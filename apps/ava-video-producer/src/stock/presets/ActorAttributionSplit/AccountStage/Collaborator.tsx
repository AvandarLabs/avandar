import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PERSON } from "../attributionLayout.constants";
import { getHeadY } from "../getAttributionPlaces";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../ActorAttributionSplit.schema";
import type { ReactNode } from "react";

type Props = {
  person: Input["collaborators"][number];
  index: number;
  accent: string;
  type: RoomyType;
};

/** One person who works with the accounts, and their name. */
export function Collaborator({
  person,
  index,
  accent,
  type: { fontSize, drop },
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const outline = useCappedStroke("hairline");
  const body = useCappedStroke("emphasis");
  const headY = getHeadY(index);
  const { x, name } = PERSON;
  const line = { profile: tokens.sketch.shape, stroke: accent };
  return (
    <g data-collaborator={person.id}>
      <SteadyShape
        {...line}
        shape={{ kind: "circle", cx: x, cy: headY, r: 18 }}
        fill={tokens.color.surface}
        strokeWidth={outline}
      />
      <SteadyShape
        {...line}
        shape={{
          kind: "path",
          d: `M${x - 20} ${headY + 50} V${headY + 30} Q${x} ${headY + 10} ${x + 20} ${headY + 30} V${headY + 50}`,
        }}
        strokeWidth={body}
      />
      <LabelInRoom
        text={person.label}
        x={name.x}
        y={headY + name.y + drop}
        width={name.width}
        maxLines={name.maxLines}
        bottom={headY + name.bottom}
        fontSize={fontSize}
        fit={{
          slotId: `collaborators.${index}.label`,
          fieldPath: ["collaborators", index, "label"],
        }}
      />
    </g>
  );
}
