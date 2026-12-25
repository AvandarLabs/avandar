import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  radius: number;
  /** The number of the visit in the input, counted from 1. */
  number: number;
  fit: TextFitHint;
  /** The check it marks on the map. A key beside the map has none. */
  checkId?: string;
};

/** The largest line that leaves the number free. */
const HEAVIEST = 1.5;

/** A small ring with the number of a visit, on the map or beside its value. */
export function ObservationBadge({
  x,
  y,
  radius,
  number,
  fit,
  checkId,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(useCappedStroke("emphasis"), HEAVIEST);
  const fontSize = radius > 10 ? 14 : 12;
  const baseline = y + fontSize * 0.36;
  return (
    <>
      <circle
        data-point-check={checkId}
        cx={x}
        cy={y}
        r={radius}
        fill={color.ground}
      />
      <SteadyShape
        shape={{ kind: "circle", cx: x, cy: y, r: radius }}
        profile={{ ...sketch.shape, roughness: 0 }}
        stroke={color.highlight}
        strokeWidth={strokeWidth}
      />
      <LabelInRoom
        text={String(number)}
        x={x}
        y={baseline}
        width={2 * radius + 4}
        maxLines={3}
        bottom={baseline + 0.3 * fontSize}
        anchor="middle"
        {...{ fontSize, fit }}
      />
    </>
  );
}
