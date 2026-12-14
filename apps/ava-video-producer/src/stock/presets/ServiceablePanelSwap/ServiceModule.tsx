import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../primitives/SketchedShape";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type {
  TextFitContainer,
  TextFitHint,
} from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  module: { id: string; label: string };
  fieldPath: ReadonlyArray<string | number>;
  x: number;
  y: number;
  isReplacement?: boolean;
  isRemoved?: boolean;
  accent: string;
};
function _getModuleContainer(
  x: number,
  y: number,
  radius: number,
  strokeWidth: number,
): TextFitContainer {
  return {
    left: x,
    top: y,
    width: 136,
    height: 128,
    radius,
    stroke: strokeWidth / 2,
  };
}

function _getModuleFit(
  fieldPath: Props["fieldPath"],
  container: TextFitContainer,
): TextFitHint {
  return { slotId: fieldPath.join("."), fieldPath, container };
}

/**
 * A complete module keeps its original identity and readable label in transit.
 */
export function ServiceModule(props: Readonly<Props>): ReactNode {
  const {
    module,
    fieldPath,
    x,
    y,
    isReplacement = false,
    isRemoved = false,
    accent,
  } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const stroke = scales.stroke(tokens.stroke.default);
  const container = _getModuleContainer(x, y, scales.corner(6), stroke);
  return (
    <g>
      <StockRect
        data-module={isReplacement ? undefined : module.id}
        data-replacement={isReplacement ? module.id : undefined}
        data-removed-original={isRemoved ? module.id : undefined}
        x={container.left}
        y={container.top}
        width={container.width}
        height={container.height}
        rx={container.radius}
        fill={tokens.color.surface}
        stroke={isReplacement ? accent : tokens.color.line}
        strokeWidth={stroke}
      />
      <LabelSlots
        fits={[_getModuleFit(fieldPath, container)]}
        labels={[[module.label, x + 10, y + 24, 116, 14, 5]]}
      />
      <SketchedShape
        shape={{ kind: "path", d: `M${x + 60} ${y} v-8 h16 v8` }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={tokens.color.accentAlt}
        strokeWidth={scales.stroke(tokens.stroke.emphasis)}
      />
    </g>
  );
}
