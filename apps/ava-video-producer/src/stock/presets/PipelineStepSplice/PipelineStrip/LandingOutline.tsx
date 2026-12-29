import { prop } from "@avandar/utils";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CHAIN_Y, JOINT_WIDTH } from "../getSpliceGeometryFromInputAndFrame";
import { SpliceModuleShared } from "../SpliceModule/SpliceModuleShared/SpliceModuleShared";
import type { SpliceStep } from "../getSpliceGeometryFromInputAndFrame";
import type { ReactNode } from "react";

type Props = { steps: readonly SpliceStep[]; opacity: number };

/**
 * The outline's lines, each drawn from an end that stands still while the card
 * falls, so its dashes do too.
 */
function _getOutlinePath({
  center,
  width,
  cardBottom,
  strokeWidth,
}: Readonly<{
  center: number;
  width: number;
  cardBottom: number;
  strokeWidth: number;
}>): string {
  const [left, right] = [center - width / 2, center + width / 2];
  const bottom = CHAIN_Y + SpliceModuleShared.STEP_BOX.height;
  const isTopFree = cardBottom <= CHAIN_Y - strokeWidth / 2;
  const top = isTopFree ? CHAIN_Y : Math.max(CHAIN_Y, cardBottom);
  return [
    `M${left} ${bottom}V${top}M${right} ${bottom}V${top}`,
    `M${center} ${bottom}H${left}M${center} ${bottom}H${right}`,
    isTopFree ? `M${center} ${top}H${left}M${center} ${top}H${right}` : "",
  ].join("");
}

/**
 * The empty place the new card comes down into. It widens with the gap and
 * reaches the card's own size once the gap is open. Only the part under the
 * falling card is drawn, because a theme's cards may be clear and its lines
 * wide enough to reach the card's words. Drawn by `PipelineStrip` until the
 * card fills it.
 */
export function LandingOutline({ steps, opacity }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { width, height } = SpliceModuleShared.STEP_BOX;
  const at = steps.findIndex(prop("isInserted"));
  const [before, card, after] = steps.slice(at - 1);
  const left = before.x + width;
  const openShare = (after.x - left - JOINT_WIDTH) / (width + JOINT_WIDTH);
  const strokeWidth = scales.stroke(tokens.stroke.hairline);
  const d = _getOutlinePath({
    center: (left + after.x) / 2,
    width: width * openShare,
    cardBottom: card.y + height,
    strokeWidth,
  });
  return (
    <g data-landing-outline="" opacity={opacity}>
      <SteadyShape
        shape={{ kind: "path", d }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.inactive}
        strokeWidth={strokeWidth}
        strokeDasharray={tokens.dash.placeholder.join(" ")}
      />
    </g>
  );
}
