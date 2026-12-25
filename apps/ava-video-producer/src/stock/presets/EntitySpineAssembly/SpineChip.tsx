import { useCopyFill } from "../../primitives/RoomyLabel/useCardInk";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FIGURES_WIDTH } from "./getLineRole";
import { SPINE_CHIPS } from "./spineLayout.constants";
import { SpineLine } from "./SpineLine";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  /** The left edge, and the width around the number. */
  x: number;
  width: number;
  /** The height of the middle. */
  middle: number;
  height: number;
  fontSize: RoomyType["fontSize"];
  accent: string;
  fit: Required<Pick<TextFitHint, "slotId" | "fieldPath">>;
  /** Names the copy on its outline. */
  "data-contribution-body"?: string;
};

/** A chip's corner before the theme's corner style. */
const CORNER = 3;
/** The heaviest edge that keeps two chips of a row apart. */
const HEAVIEST = 1.5;
/** From the middle of figures to their baseline, as a share of their size. */
const HALF_FIGURE = 0.36;

/** An exact number on its own card, which hides whatever it passes. */
export function SpineChip({
  text,
  x,
  width,
  middle,
  height,
  fontSize,
  accent,
  fit,
  ...marks
}: Readonly<Props>): ReactNode {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const fill = useCopyFill();
  const strokeWidth = Math.min(useCappedStroke("hairline"), HEAVIEST);
  const radius = scales.corner(CORNER);
  const y = middle - height / 2;
  const container = { left: x, top: y, width, height, radius };
  return (
    <>
      <SteadyRect
        {...marks}
        {...{ x, y, width, height, fill, strokeWidth }}
        rx={radius}
        stroke={accent}
      />
      <SpineLine
        width={FIGURES_WIDTH}
        {...{ text, fontSize }}
        x={x + SPINE_CHIPS.inset}
        y={middle + HALF_FIGURE * fontSize}
        room={SPINE_CHIPS.room}
        card="copy"
        fit={{
          ...fit,
          container: { ...container, stroke: strokeWidth / 2 },
        }}
      />
    </>
  );
}
