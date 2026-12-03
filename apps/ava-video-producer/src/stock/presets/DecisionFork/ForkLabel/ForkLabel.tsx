import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useDecisionTextSlot } from "../useDecisionTextSlot";
import { ForkLabelLines } from "./ForkLabelLines";
import { getForkLabelLayout } from "./getForkLabelLayout";
import type { ReactNode } from "react";

type Props = {
  text: string;
  x: number;
  y: number;
  /** The decision role. Explicit size keeps its authored pixel size. */
  role?: "choice" | "question";
  size?: number;
  width?: number;
  fill?: string;
  slotId?: string;
};
/**
 * Stable literal-spacing fork lines share pure measured layout with preflight.
 */
export function ForkLabel({
  text,
  x,
  y,
  role = "choice",
  size,
  width = 168,
  fill,
  slotId,
}: Readonly<Props>): ReactNode {
  const roleStyle = GraphicThemeHooks.useGraphicTokens().text.graphic[role];
  const fontSize = size ?? roleStyle.fontSize;
  const { lineGap } = GraphicThemeHooks.useGraphicProps({
    name: "DecisionFork",
    props: {},
  });
  const context = useDecisionTextSlot(slotId);
  const fitted = getForkLabelLayout({
    text,
    x,
    y,
    role,
    fontSize,
    width,
    lineGap,
    roleStyle,
    slotId,
    context,
  });
  return (
    <g aria-label={text}>
      <ForkLabelLines
        fitted={fitted}
        role={role}
        roleStyle={roleStyle}
        fill={fill}
        slotId={slotId}
      />
    </g>
  );
}
