import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { getTextFitInsideOwnBounds } from "../../../textFit/getTextFitInsideOwnBounds";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { withContainer } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CREDIT } from "../fundingStage.constants";
import type { FundingLook } from "../fundingLook/useFundingLook";
import type { CreditPose } from "../fundingScene/getFundingSceneFromPlan";
import type { ReactNode } from "react";

/** Where the mark starts, from the middle of its credit. */
const BASELINE = { x: -12, y: 3 };

type Props = { credit: CreditPose; look: FundingLook };

function _getMarkSlot({
  credit: { identity, x, y },
  lineWidth,
  theme,
}: Readonly<{
  credit: CreditPose;
  lineWidth: number;
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>;
}>) {
  const { donor, donorIndex, unitIndex } = identity;
  const { radius } = CREDIT;
  return withContainer({
    slot: getLiteralDataTextSlot({
      theme,
      item: "pooled-donor-allocation",
      slotId: `tokens.${donorIndex}.${unitIndex}.mark`,
      fieldPath: ["contributions", donorIndex, "mark"],
      text: donor.mark,
      x: x + BASELINE.x,
      y: y + BASELINE.y,
      width: 2 * radius,
      unsupportedGeometry: theme.semantic.sketch.shape.roughness
        ? "rough-shape"
        : undefined,
    }),
    container: {
      left: x - radius,
      top: y - radius,
      width: 2 * radius,
      height: 2 * radius,
      radius,
      stroke: lineWidth / 2,
    },
  });
}

/** The donor's mark, which a credit keeps from the first tray to the last. */
export function DonorMark({ credit, look }: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const lineWidth = look.lines.credit;
  const spaced = _getMarkSlot({ credit, lineWidth, theme });
  // Two wide letters fill a credit. A theme that sets letters far apart then
  // has to leave them together, or they would not fit in at all.
  const { letterSpacing: _spacing, ...unspaced } = spaced.role;
  const slot = getTextFitInsideOwnBounds(spaced).ok
    ? spaced
    : { ...spaced, role: unspaced };
  return (
    <PaintedLiteralDataText
      fitted={measureSlotForPaint({ collector, slot })}
      position={BASELINE}
      color={look.mark}
    />
  );
}
