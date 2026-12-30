import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CacheLiteral } from "../CacheLiteral";
import { PANEL_CORNER } from "../cacheReuseShape";
import { OriginText } from "./OriginText";
import type { Input } from "../CacheReuse.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string; originActive: number };

function _getOriginPanel({
  tokens,
  scales,
}: Readonly<{
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
}>) {
  return {
    left: 410,
    top: 365,
    width: 510,
    height: 130,
    radius: scales.corner(PANEL_CORNER),
    stroke: scales.stroke(tokens.stroke.default) / 2,
    unsupportedGeometry: tokens.sketch.box.roughness
      ? ("rough-box" as const)
      : undefined,
  };
}

function _getOriginLabelFit(origin: ReturnType<typeof _getOriginPanel>) {
  return {
    slotId: "systemLabels.origin",
    fieldPath: ["systemLabels", "origin"],
    container: origin,
    unsupportedGeometry: origin.unsupportedGeometry,
  };
}

function _getOriginResultFit(origin: ReturnType<typeof _getOriginPanel>) {
  return {
    slotId: "origin.resultLabel",
    fieldPath: ["result", "label"],
    container: origin,
    unsupportedGeometry: origin.unsupportedGeometry,
  };
}

function _getOriginLiteral({
  value,
  container,
}: Readonly<{ value: string; container: ReturnType<typeof _getOriginPanel> }>) {
  return {
    value,
    slotId: "origin.value",
    fieldPath: ["result", "value"],
    x: 430,
    y: 480,
    container,
  };
}
/** The distant source holds the supplied result and lights only on a miss. */
export function CacheOrigin(props: Readonly<Props>): ReactNode {
  const { input, accent, originActive } = props;
  const { opacity } = GraphicThemeHooks.useGraphicTheme().atomic;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const origin = _getOriginPanel({ tokens, scales });
  return (
    <g>
      <StockRect
        data-origin-panel="true"
        x={origin.left}
        y={origin.top}
        width={origin.width}
        height={origin.height}
        rx={origin.radius}
        fill={tokens.color.surface}
        stroke={accent}
        strokeWidth={origin.stroke * 2}
        strokeOpacity={opacity["20"] + originActive * (1 - opacity["20"])}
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
      <CacheLiteral
        {..._getOriginLiteral({ value: input.result.value, container: origin })}
      />
    </g>
  );
}
