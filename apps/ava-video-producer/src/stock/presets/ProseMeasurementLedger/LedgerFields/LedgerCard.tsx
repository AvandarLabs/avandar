import { useCopyFill } from "../../../primitives/RoomyLabel/useCardInk";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCardPose } from "../getCardPose";
import { getFieldValue } from "../getFieldValue";
import { CardWords } from "./CardWords";
import { useCardFitHints } from "./useCardFitHints";
import type { Point } from "../ledgerLayout.constants";
import type { Transfer } from "../ledgerSchedule";
import type { Input } from "../ProseMeasurementLedger.schema";
import type { ProseSemanticRole } from "../ProseSemanticRoles";
import type { FieldType } from "../useFieldType";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  role: ProseSemanticRole;
  frame: number;
  accent: string;
  type: FieldType;
  transfer: Transfer;
  /** The left side of the word and the height the card shows at. */
  start: Point;
};

/** A part of the sentence with the name of its field, on its way or there. */
export function LedgerCard({
  input,
  role,
  frame,
  accent,
  type,
  transfer,
  start,
}: Readonly<Props>): ReactNode {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { text, fragmentIndex } = getFieldValue({ input, role });
  const column = type.columns[role];
  const pose = getCardPose({ frame, column, start, transfer, motion });
  const { width } = column;
  const box = { x: pose.x, y: pose.y, width, height: type.height };
  const outline = useQuietLineColor({ accent, on: "ground" });
  const fill = useCopyFill();
  const strokeWidth = useCappedStroke("hairline");
  const rx = scales.corner(corner.chip);
  const fits = useCardFitHints({
    ...{ role, fragmentIndex, box, radius: rx, strokeWidth },
    isMoving: pose.isMoving,
  });
  return (
    <g
      data-role={role}
      data-value={text}
      data-numeric-value={role === "value" ? Number(text) : undefined}
      opacity={pose.opacity}
    >
      <SteadyRect
        data-transfer-role={role}
        {...{ ...box, rx, strokeWidth }}
        fill={fill}
        stroke={outline}
      />
      <CardWords {...{ role, text, box, type, fits }} />
    </g>
  );
}
