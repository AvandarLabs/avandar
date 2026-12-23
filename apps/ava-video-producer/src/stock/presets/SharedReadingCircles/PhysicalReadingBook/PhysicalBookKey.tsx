import { SketchedShape } from "../../../primitives/SketchedShape";
import { SceneText } from "../SceneText";
import type { usePhysicalReadingBookPresentation } from "./usePhysicalReadingBookPresentation";
import type { ReactNode } from "react";

/** Paints physical book key at its authored placement. */
export function PhysicalBookKey({
  props,
  presentation,
}: Readonly<{
  props: Readonly<{
    groupIndex: number;
    bookX: number;
    bookY: number;
    accent: string;
  }>;
  presentation: ReturnType<typeof usePhysicalReadingBookPresentation>;
}>): ReactNode {
  return (
    <g data-book-key={presentation.book.id}>
      <SketchedShape
        shape={{ kind: "circle", cx: 0, cy: 0, r: 10 }}
        profile={presentation.tokens.sketch.shape}
        fill={presentation.tokens.color.surface}
        stroke={props.accent}
      />
      <SceneText
        text={String(props.groupIndex + 1)}
        fieldPath={["readingGroups", props.groupIndex]}
        slotId={`readingGroups.${props.groupIndex}.bookNumber`}
        canvasOffset={{ x: props.bookX, y: props.bookY }}
        container={{
          left: -10,
          top: -10,
          width: 20,
          height: 20,
          radius: 10,
          stroke: 0.5,
        }}
        anchor="middle"
        slot={[0, 4, 18, 12, 1]}
      />
    </g>
  );
}
