import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { STAMP_PADDING } from "./attributionLayout.constants";
import { CenteredLabel } from "./CenteredLabel";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = {
  label: string;
  /** Names the place that shows the account, and the account it shows. */
  slotId: string;
  accountIndex: number;
  bounds: { x: number; y: number; width: number; height: number };
  card: "surface" | "elevated";
  color: string;
  type: RoomyType;
};

/** A stamp's corner before the corner style scales it. */
const STAMP_CORNER = 6;

/** The name of an account on a card, on the stage or in the record. */
export function AccountStamp({
  label,
  slotId,
  accountIndex,
  bounds,
  card,
  color,
  type,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const { x, y, width, height } = bounds;
  return (
    <>
      <SteadyRect
        {...bounds}
        rx={scales.corner(STAMP_CORNER)}
        fill={tokens.color[card]}
        stroke={color}
        strokeWidth={strokeWidth}
      />
      <CenteredLabel
        text={label}
        x={x + STAMP_PADDING}
        width={width - 2 * STAMP_PADDING}
        middle={y + height / 2}
        height={height - strokeWidth}
        type={type}
        card={card}
        fit={{ slotId, fieldPath: ["accounts", accountIndex, "label"] }}
      />
    </>
  );
}
