import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ProposalLabelConnector } from "./ProposalLabelConnector";
import type { ReactNode } from "react";

type Props = {
  label: string;
  bookingId: string;
  commitmentIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  accent: string;
  isProposal?: boolean;
};
/**
 * A connected caption keeps a travelling proposal clear of fixed commitments.
 */
export function PlannerBookingLabel(props: Readonly<Props>): ReactNode {
  const {
    label,
    bookingId,
    x,
    y,
    width,
    height,
    accent,
    isProposal = false,
  } = props;
  const fits = useBookingLabelFits(props);
  return (
    <g data-booking-label={bookingId}>
      {isProposal ? (
        <ProposalLabelConnector {...{ x, y, width, height, accent }} />
      ) : undefined}
      <LabelSlots
        fits={fits}
        labels={[
          [
            label,
            isProposal ? 240 : x + 4,
            isProposal ? 465 : y + 20,
            isProposal ? 540 : width - 8,
            12,
            isProposal ? 1 : 4,
          ],
        ]}
      />
    </g>
  );
}

function useBookingLabelFits(
  props: Readonly<Props>,
): Parameters<typeof LabelSlots>[0]["fits"] {
  const { commitmentIndex, x, y, width, height, isProposal } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const radius = scales.corner(5);
  const stroke = scales.stroke(tokens.stroke.default) / 2;
  const isRough = Boolean(tokens.sketch.box.roughness);
  return [
    {
      slotId: `commitments.${commitmentIndex}.${isProposal ? "proposalLabel" : "label"}`,
      fieldPath: ["commitments", commitmentIndex, "label"],
      container: isProposal
        ? undefined
        : {
            left: x,
            top: y,
            width,
            height,
            radius,
            stroke,
          },
      unsupportedGeometry: !isProposal && isRough ? "rough-pill" : undefined,
    },
  ];
}
