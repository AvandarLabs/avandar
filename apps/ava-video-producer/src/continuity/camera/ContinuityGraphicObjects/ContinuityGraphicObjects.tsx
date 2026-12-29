import { SvgObjectDeparture } from "../../../motion-components/SvgObjectDeparture";
import { TraversalPresentationContext } from "../../../stock/graphics-networks/NodeTraversal/TraversalPresentationContext";
import { StockGraphic } from "../../../stock/StockGraphic/StockGraphic";
import { useContinuityAppearance } from "../../ContinuityAppearanceContext/useContinuityAppearance";
import { ContinuityTimeline } from "../../ContinuityTimeline/ContinuityTimeline";
import type { ContinuityBeat } from "../../continuitySchema/continuitySchema";
import type { ReactNode } from "react";

type Props = {
  content: Extract<
    ContinuityBeat["content"],
    {
      kind: "stock";
    }
  >;
  frame: number;
};
/**
 * Isolate one graphic object so it can exit while its surroundings stay in
 * place. The stock graphic inherits the composition's theme and adds its
 * preset override. A diagram the film presents in its own way learns so from
 * the beat, not from its request.
 */
export function ContinuityGraphicObjects({ content, frame }: Props): ReactNode {
  const { cameraMotion } = useContinuityAppearance();
  const flight = cameraMotion ? content.flight : undefined;
  const props = {
    ...content.request,
    frame: ContinuityTimeline.sampleStockFrame({
      frame,
      settleFrame: content.settleFrame,
      clock: content.clock,
    }),
    width: 960,
    height: 600,
  };
  const graphic = <StockGraphic {...props} />;
  return (
    <TraversalPresentationContext value={content.presentation ?? {}}>
      {!flight || frame < flight.at ? (
        graphic
      ) : (
        <SvgObjectDeparture frame={frame} flight={flight}>
          {graphic}
        </SvgObjectDeparture>
      )}
    </TraversalPresentationContext>
  );
}
