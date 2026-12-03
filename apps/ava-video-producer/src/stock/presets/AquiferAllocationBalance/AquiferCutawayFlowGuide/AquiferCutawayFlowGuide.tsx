import { SketchedShape } from "../../../primitives/SketchedShape";
import { AquiferOwnershipKey } from "../AquiferOwnershipKey";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { AquiferCutawayDrawOnLengthValue } from "../AquiferCutaway";
import type { ReactNode } from "react";

type Props = {
  itemKey: string;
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

/** Renders the flow guide with authored geometry. */
export function AquiferCutawayFlowGuide(props: Readonly<Props>): ReactNode {
  const { itemKey: key, tokens, scales, drawOnLength } = props;
  return (
    <g key={key}>
      <SketchedShape
        shape={{ kind: "path", d: props.path }}
        profile={tokens.sketch.shape}
        data-flow-guide={key}
        stroke={tokens.color.inactive}
        strokeWidth={scales.stroke(tokens.stroke.hairline)}
        strokeDasharray={props.atomic.dash.short.join(" ")}
        fill="none"
      />
      <SketchedShape
        shape={{ kind: "path", d: props.path }}
        profile={tokens.sketch.shape}
        data-flow={key}
        data-quantity={props.value}
        pathLength={drawOnLength}
        strokeDasharray={drawOnLength}
        strokeDashoffset={drawOnLength - props.progress}
        opacity={props.value ? 1 : 0}
        stroke={props.color}
        strokeWidth={scales.stroke(7)}
        fill="none"
      />
      <g data-flow-ownership={key}>
        <AquiferOwnershipKey
          number={props.number}
          x={props.x}
          y={props.y}
          slotId={`flowKeys.${key}`}
        />
      </g>
    </g>
  );
}
