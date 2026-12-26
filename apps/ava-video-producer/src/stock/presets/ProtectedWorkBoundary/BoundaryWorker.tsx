import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { WORKER } from "./boundaryLayout.constants";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = {
  hand: { x: number; y: number };
  label: string;
  accent: string;
  type: RoomyType;
};

/** The radius of the hand. */
const HAND = 5;

/** The worker in the margin, with one arm that goes along with the request. */
export function BoundaryWorker({
  hand,
  label,
  accent,
  type: { fontSize },
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("emphasis");
  const { x, y, size } = WORKER;
  return (
    <g>
      <LabelInRoom
        {...{ ...WORKER.label, fontSize, text: label }}
        fit={{ slotId: "workerLabel", fieldPath: ["workerLabel"] }}
      />
      <PersonGlyph {...{ x, y, size }} color={accent} omittedArms="right" />
      <g data-worker-arm="true">
        <SteadyShape
          shape={{ kind: "path", d: `M${x} ${y} L${hand.x} ${hand.y}` }}
          profile={sketch.shape}
          stroke={accent}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
      </g>
      <circle
        data-worker-hand="true"
        cx={hand.x}
        cy={hand.y}
        r={HAND}
        fill={accent}
      />
    </g>
  );
}
