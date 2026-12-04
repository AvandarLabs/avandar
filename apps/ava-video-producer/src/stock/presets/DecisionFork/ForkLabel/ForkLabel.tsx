import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ForkLabelLines } from "./ForkLabelLines";
import { getForkLabelLayout } from "./getForkLabelLayout";
import { getForkLabelSlot } from "./getForkLabelSlot";
import type { TextFitHint } from "../../../textFit/textFit.types";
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
  /** Local geometry for the collector measurement. */
  fit?: TextFitHint;
};
/**
 * Stable literal-spacing fork lines share pure measured layout with preflight.
 */
export function ForkLabel({
  role = "choice",
  size,
  width = 168,
  fill,
  ...labelProps
}: Readonly<Props>): ReactNode {
  const roleStyle = GraphicThemeHooks.useGraphicTokens().text.graphic[role];
  const fontSize = size ?? roleStyle.fontSize;
  const { lineGap } = GraphicThemeHooks.useGraphicProps({
    name: "DecisionFork",
    props: {},
  });
  const collector = useTextFitCollector();
  const options = { ...labelProps, role, fontSize, width, lineGap, roleStyle };
  const reported = collector?.report(getForkLabelSlot(options));
  if (reported && !reported.ok) {
    return null;
  }
  const fitted = reported?.value ?? getForkLabelLayout(options);
  return (
    <g aria-label={labelProps.text}>
      <ForkLabelLines
        fitted={fitted}
        role={role}
        roleStyle={roleStyle}
        fill={fill}
        slotId={labelProps.slotId}
      />
    </g>
  );
}
