import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../primitives/SketchedShape";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BlockNumberText } from "./BlockNumberText";
import type { ReactNode } from "react";

type Props = {
  heading: string;
  index: number;
  poseKind: "source" | "result";
  x: number;
  y: number;
  opacity: number;
  width: number;
  showBlockNumbers: boolean;
  accent: string;
};

function _shiftHeadingSlot(
  baseSlot: ReturnType<typeof useStockWrappedTextSlot>,
  x: number,
  y: number,
): ReturnType<typeof useStockWrappedTextSlot> {
  const deltaY = y - baseSlot.y;
  return {
    ...baseSlot,
    x: x + 30,
    y,
    availableBounds: baseSlot.availableBounds
      ? { ...baseSlot.availableBounds, y: baseSlot.availableBounds.y + deltaY }
      : undefined,
  };
}

/** A readable block heading and optional ordinal stay keyed by their color. */
export function BlockCaption(props: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const baseSlot = useStockWrappedTextSlot(
    `blocks.${props.index}.${props.poseKind}Heading`,
  );
  const headingSlot = _shiftHeadingSlot(baseSlot, props.x, props.y);
  return (
    <g opacity={props.opacity}>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${props.x} ${props.y + 37} h${props.width}`,
        }}
        profile={tokens.sketch.shape}
        stroke={props.accent}
      />
      <LabelSlots
        labels={[[props.heading, props.x + 30, props.y, 190, 12, 3]]}
        slotContexts={[headingSlot]}
      />
      {props.showBlockNumbers ? (
        <BlockNumberText
          slotId={`blocks.${props.index}.${props.poseKind}Number`}
          index={props.index}
          x={props.x + 4}
          y={props.y}
        />
      ) : undefined}
    </g>
  );
}
