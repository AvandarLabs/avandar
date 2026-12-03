import { useTextFitCollector } from "../../../textFit/TextFitCollectorContext";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ForkLabelLines } from "./ForkLabelLines";
import { getForkLabelLayout, getForkLabelSlot } from "./getForkLabelLayout";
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
export function ForkLabel(props: Readonly<Props>): ReactNode {
  const {
    text,
    x,
    y,
    role = "choice",
    size,
    width = 168,
    fill,
    slotId,
    fit,
  } = props;
  const roleStyle = GraphicThemeHooks.useGraphicTokens().text.graphic[role];
  const fontSize = size ?? roleStyle.fontSize;
  const { lineGap } = GraphicThemeHooks.useGraphicProps({
    name: "DecisionFork",
    props: {},
  });
  const collector = useTextFitCollector();
  const options = {
    text,
    x,
    y,
    role,
    fontSize,
    width,
    lineGap,
    roleStyle,
    slotId,
    fit,
  };
  const reported = collector?.report(getForkLabelSlot(options));
  if (reported && !reported.ok) {
    return null;
  }
  const fitted = reported?.value ?? getForkLabelLayout(options);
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
