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
export function BlockCaption({
  index,
  poseKind,
  x,
  y,
  opacity,
  width,
  accent,
  heading,
  showBlockNumbers,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const baseSlot = useStockWrappedTextSlot(
    `blocks.${index}.${poseKind}Heading`,
  );
  const headingSlot = _shiftHeadingSlot(baseSlot, x, y);
  return (
    <g opacity={opacity}>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${x} ${y + 37} h${width}`,
        }}
        profile={tokens.sketch.shape}
        stroke={accent}
      />
      <LabelSlots
        labels={[[heading, x + 30, y, 190, 12, 3]]}
        slotContexts={[headingSlot]}
      />
      {showBlockNumbers ? (
        <BlockNumberText
          slotId={`blocks.${index}.${poseKind}Number`}
          index={index}
          x={x + 4}
          y={y}
        />
      ) : undefined}
    </g>
  );
}
