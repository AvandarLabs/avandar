import { SketchedShape } from "../../../primitives/SketchedShape";
import { AquiferOwnershipKey } from "../AquiferOwnershipKey";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type {
  AquiferCutawayDrawOnLengthValue,
  AquiferFlowPath,
} from "../AquiferCutaway";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  itemKey: string;
  valueField: AquiferFlowPath["valueField"];
  path: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  atomic: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>["atomic"];
  value: number;
  drawOnLength: AquiferCutawayDrawOnLengthValue;
  progress: number;
  color: string;
  number: number;
  x: number;
  y: number;
};

function _getGuidePaint({
  itemKey,
  path,
  atomic,
  tokens,
  scales,
}: Readonly<Props>): ComponentProps<typeof SketchedShape> &
  Record<`data-${string}`, unknown> {
  return {
    shape: { kind: "path", d: path },
    profile: tokens.sketch.shape,
    "data-flow-guide": itemKey,
    stroke: tokens.color.inactive,
    strokeWidth: scales.stroke(tokens.stroke.hairline),
    strokeDasharray: atomic.dash.short.join(" "),
    fill: "none",
  };
}

function _getFlowPaint({
  itemKey,
  path,
  tokens,
  scales,
  value,
  color,
  drawOnLength,
  progress,
}: Readonly<Props>): ComponentProps<typeof SketchedShape> &
  Record<`data-${string}`, unknown> {
  return {
    shape: { kind: "path", d: path },
    profile: tokens.sketch.shape,
    "data-flow": itemKey,
    "data-quantity": value,
    pathLength: drawOnLength,
    strokeDasharray: drawOnLength,
    strokeDashoffset: drawOnLength - progress,
    opacity: value ? 1 : 0,
    stroke: color,
    strokeWidth: scales.stroke(7),
    fill: "none",
  };
}

/** Paints the two flow paths and their shared ownership number. */
export function AquiferCutawayFlowGuide(props: Readonly<Props>): ReactNode {
  const { itemKey, number, x, y, valueField } = props;
  return (
    <g key={itemKey}>
      <SketchedShape {..._getGuidePaint(props)} />
      <SketchedShape {..._getFlowPaint(props)} />
      <g data-flow-ownership={itemKey}>
        <AquiferOwnershipKey
          {...{ number, x, y }}
          slotId={`flowKeys.${itemKey}`}
          fieldPath={["flows", valueField]}
        />
      </g>
    </g>
  );
}
