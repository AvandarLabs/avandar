import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CacheLiteral } from "../CacheLiteral";
import { PANEL_CORNER } from "../cacheReuseShape";
import { OriginText } from "./OriginText";
import type { Input } from "../CacheReuse.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string; originActive: number };
/** The distant source holds the supplied result and lights only on a miss. */
export function CacheOrigin(props: Readonly<Props>): ReactNode {
  const { input, accent, originActive } = props;
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const origin = _getOriginPanel(
    scales.corner(PANEL_CORNER),
    scales.stroke(tokens.stroke.default) / 2,
  );
  return (
    <g>
      <StockRect
        data-origin-panel="true"
        x={410}
        y={365}
        width={510}
        height={130}
        rx={scales.corner(PANEL_CORNER)}
        fill={tokens.color.surface}
        stroke={accent}
        strokeWidth={scales.stroke(tokens.stroke.default)}
        strokeOpacity={
          atomic.opacity["20"] + originActive * (1 - atomic.opacity["20"])
        }
      />
      <OriginText
        fit={_getOriginLabelFit(origin)}
        text={input.systemLabels.origin}
        y={393}
        size={18}
        lines={2}
      />
      <OriginText
        fit={_getOriginResultFit(origin)}
        text={input.result.label}
        y={440}
        size={16}
        lines={1}
      />
      <CacheLiteral {..._getOriginLiteral(input.result.value, origin)} />
    </g>
  );
}

function _getOriginPanel(radius: number, stroke: number) {
  return {
    left: 410,
    top: 365,
    width: 510,
    height: 130,
    radius,
    stroke,
  };
}

function _getOriginLabelFit(origin: ReturnType<typeof _getOriginPanel>) {
  return {
    slotId: "systemLabels.origin",
    fieldPath: ["systemLabels", "origin"],
    container: origin,
  };
}

function _getOriginResultFit(origin: ReturnType<typeof _getOriginPanel>) {
  return {
    slotId: "origin.resultLabel",
    fieldPath: ["result", "label"],
    container: origin,
  };
}

function _getOriginLiteral(
  value: string,
  container: ReturnType<typeof _getOriginPanel>,
) {
  return {
    value,
    slotId: "origin.value",
    fieldPath: ["result", "value"],
    x: 430,
    y: 480,
    container,
  };
}
