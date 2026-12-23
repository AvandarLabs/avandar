import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Input } from "./PluginCapabilityInstall.schema";
import type { ReactNode } from "react";

type Props = { input: Input; y: number; accent: string };
function _createUtilityLabelFits(
  container: TextFitHint["container"],
): TextFitHint[] {
  return [
    {
      slotId: "utility.label",
      fieldPath: ["utility", "label"],
      container,
    },
    {
      slotId: "utility.operationLabel",
      fieldPath: ["utility", "operationLabel"],
      container,
    },
  ];
}

/** A single named count utility with a fixed operation. */
export function UtilityModule({
  input,
  y,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const radius = scales.corner(tokens.corner.label);
  const container = {
    left: 508,
    top: y,
    width: 379,
    height: 100,
    radius,
    stroke: 0.5,
  };
  return (
    <g>
      {" "}
      <StockRect
        data-utility-body=""
        x={508}
        y={y}
        width={379}
        height={100}
        rx={radius}
        fill={tokens.color.surface}
        stroke={accent}
      />
      <LabelSlots
        fits={_createUtilityLabelFits(container)}
        labels={[
          [input.utility.label, 522, y + 22, 350, 14, 3],
          [input.utility.operationLabel, 522, y + 76, 350, 12, 2],
        ]}
      />
    </g>
  );
}
