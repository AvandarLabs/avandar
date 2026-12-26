import { Motion } from "../../../motion";
import { MarkerDot } from "../../graphics-common/MarkerDot";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CONNECTOR_Y } from "./DataPipeline.constants";
import { useConnectorSpan } from "./useConnectorSpan";
import type { StageTransfer } from "./getPipelineStateFromFrame";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  transfer: StageTransfer;
  /** Left edge of the card the marker leaves. */
  stageX: number;
};

/**
 * The marker one stage hands to the next. It leaves the painted edge of its
 * card, touches the next card on the contact frame and dissolves there while
 * that stage starts working. Its halo closes in as it nears either card.
 */
export function PipelineMarker({
  frame,
  accent,
  transfer,
  stageX,
}: Readonly<Props>): ReactNode {
  const packet = GraphicThemeHooks.useGraphicProps({
    name: "Packet",
    props: {},
  });
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { left, right } = useConnectorSpan(stageX);
  const radius = Math.min(packet.radius, (right - left) / 4);
  const progress = getSteadyProgress({
    frame,
    from: transfer.departsAt,
    to: transfer.contactsAt,
    easing: getLandingEasingFromCurve(motion.travel.easing),
  });
  const dissolved = getSteadyProgress({
    frame,
    from: transfer.contactsAt,
    to: transfer.endsAt,
    easing: motion.exit.easing,
  });
  const x = Motion.mix({
    t: progress,
    from: left + radius,
    to: right - radius,
  });
  return (
    <g
      opacity={1 - dissolved}
      data-pipeline-marker={transfer.stageIndex}
      data-pipeline-seated={frame >= transfer.contactsAt}
    >
      <MarkerDot
        {...{ x, radius }}
        y={CONNECTOR_Y}
        room={Math.min(x - left, right - x)}
        color={accent}
      />
    </g>
  );
}
