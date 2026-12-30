import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EnvelopeFlap } from "./EnvelopeFlaps/EnvelopeFlap";
import { EnvelopeFlaps } from "./EnvelopeFlaps/EnvelopeFlaps";
import { getFlapsFromFolds, HULL } from "./envelopeGeometryHelpers";
import { EnvelopeOpening } from "./EnvelopeOpening";
import { getAddressPlates } from "./getAddressPlates";
import { HandoffBrief } from "./HandoffBrief/HandoffBrief";
import { useEnvelopeLineWidth } from "./useEnvelopeLineWidth";
import type { Input } from "./SealedHandoff.schema";
import type { HandoffPhases } from "./useHandoffPhases";
import type { ReactNode } from "react";

type Props = {
  id: string;
  input: Input;
  accent: string;
  phases: HandoffPhases;
  /** Where the envelope's own coordinates start on the canvas. */
  canvasOffset: { x: number; y: number };
};

/**
 * The envelope around its brief. The top flap stands behind the sheet until it
 * has turned past its edge, and lies in front of it from there on.
 */
export function Envelope({
  id,
  input,
  accent,
  phases,
  canvasOffset,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useEnvelopeLineWidth();
  const { sheet, folds, isClosed, addressOpacity } = phases;
  const flaps = getFlapsFromFolds(folds);
  return (
    <>
      <SteadyRect
        x={0}
        y={0}
        {...HULL}
        rx={scales.corner(3)}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
        strokeWidth={strokeWidth}
      />
      {flaps.top.isOverBrief ? undefined : (
        <g data-raised-flap="open">
          <EnvelopeFlap
            path={flaps.top.path}
            fill={tokens.color.surface}
            stroke={accent}
          />
        </g>
      )}
      <EnvelopeOpening id={`${id}-opening`} {...{ flaps, isClosed }}>
        <HandoffBrief {...{ sheet, input, canvasOffset }} />
      </EnvelopeOpening>
      <EnvelopeFlaps
        id={`${id}-under-address`}
        plates={getAddressPlates(input)}
        {...{ flaps, isClosed, accent, addressOpacity }}
        coverProgress={folds.top}
      />
    </>
  );
}
