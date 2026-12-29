import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { useCopyFill } from "../../../primitives/RoomyLabel/useCopyFill";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke";
import { SceneText } from "../SceneText";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  groupIndex: number;
  /** Where the origin of this drawing is on the stage. */
  canvasOffset: { x: number; y: number };
  /** Tells the number on the book from the one beside its title. */
  slotName: "bookNumber" | "railNumber";
};

const RADIUS = 10;

/** The number of a book in a round badge, on the book and at its title. */
export function BookKey({
  accent,
  groupIndex,
  canvasOffset,
  slotName,
}: Readonly<Props>): ReactNode {
  const strokeWidth = Math.min(useCappedStroke("hairline"), 1.5);
  const size = 2 * RADIUS;
  return (
    <>
      <SteadyRect
        {...{ x: -RADIUS, y: -RADIUS, width: size, height: size }}
        {...{ rx: size, strokeWidth, stroke: accent, fill: useCopyFill() }}
      />
      <SceneText
        text={String(groupIndex + 1)}
        fieldPath={["readingGroups", groupIndex]}
        slotId={`readingGroups.${groupIndex}.${slotName}`}
        {...{ canvasOffset, color: useCardInk("copy") }}
        container={{
          ...{ left: -RADIUS, top: -RADIUS, width: size, height: size },
          radius: RADIUS,
          stroke: strokeWidth / 2,
        }}
        anchor="middle"
        slot={[0, 4, 18, 12, 1]}
      />
    </>
  );
}
