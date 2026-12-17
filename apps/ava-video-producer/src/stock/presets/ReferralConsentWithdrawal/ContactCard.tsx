import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type {
  TextFitCollector,
  TextFitContainer,
  TextFitHint,
} from "../../textFit/textFit.types";
import type { ContactPose, ContactStatus } from "./getPreparedContactPose";
import type { Input } from "./ReferralConsentWithdrawal.schema";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  contact: Input["plannedContacts"][number];
  pose: ContactPose;
  labels: Input["labels"];
  witnesses: readonly ContactPose[];
  index: number;
  color: string;
};
type Label = ComponentProps<typeof LabelSlots>["labels"][number];

function useContactCardCopy({
  props,
  container,
}: Readonly<{
  props: Readonly<Props>;
  container: TextFitContainer;
}>): ComponentProps<typeof LabelSlots> {
  const { contact, pose, labels, witnesses, index } = props;
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const collector = useTextFitCollector();
  if (collector) {
    witnesses.forEach((witness) => {
      _reportStatusWitness({
        collector,
        role,
        witness,
        labels,
        index,
        radius: container.radius,
      });
    });
  }
  return {
    fits: [
      {
        slotId: `plannedContacts.${index}.label`,
        fieldPath: ["plannedContacts", index, "label"],
        container,
      },
      _getStatusFit({ index, status: pose.status, container }),
    ],
    labels: [
      [contact.label, pose.x + 10, pose.y + 16, 330, 12, 3],
      _getStatusLabel({ pose, labels }),
    ],
  };
}

function _getStatusLabel({
  pose,
  labels,
}: Readonly<{ pose: ContactPose; labels: Input["labels"] }>): Label {
  return [labels[pose.status], pose.x + 10, pose.y + 64, 330, 12, 3];
}

function _getStatusFit({
  index,
  status,
  container,
}: Readonly<{
  index: number;
  status: ContactStatus;
  container: TextFitContainer;
}>): TextFitHint {
  return {
    slotId: `plannedContacts.${index}.status.${status}`,
    fieldPath: ["labels", status],
    container,
  };
}

function _getCardContainer({
  pose,
  radius,
}: Readonly<{
  pose: Pick<ContactPose, "x" | "y">;
  radius: number;
}>): TextFitContainer {
  const { x, y } = pose;
  return { left: x, top: y, width: 350, height: 100, radius, stroke: 0.5 };
}

function _reportStatusWitness({
  collector,
  role,
  witness,
  labels,
  index,
  radius,
}: Readonly<StatusWitnessOptions>): void {
  const [text, x, y, width, fontSize, maxLines] = _getStatusLabel({
    pose: witness,
    labels,
  });
  collector.report(
    getWrappedSlotFromHint({
      item: collector.item,
      role,
      tokenPath: "text.graphic.data",
      text,
      x,
      y,
      width,
      fontSize,
      maxLines,
      normalizeWhitespace: true,
      breakLongWords: true,
      hint: _getStatusFit({
        index,
        status: witness.status,
        container: _getCardContainer({ pose: witness, radius }),
      }),
    }),
  );
}

/** A prepared or held card never depicts a completed contact. */
export function ContactCard(props: Readonly<Props>): ReactNode {
  const { contact, pose, color } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const container = _getCardContainer({ pose, radius: scales.corner(5) });
  const copy = useContactCardCopy({ props, container });
  return (
    <g data-contact={contact.id} data-state={pose.isHeld ? "held" : "prepared"}>
      <StockRect
        data-contact-card={contact.id}
        x={container.left}
        y={container.top}
        width={container.width}
        height={container.height}
        rx={container.radius}
        fill={tokens.color.surface}
        stroke={color}
      />
      <LabelSlots {...copy} />
    </g>
  );
}

type StatusWitnessOptions = {
  collector: TextFitCollector;
  role: ResolvedTypeStyle;
  witness: ContactPose;
  labels: Input["labels"];
  index: number;
  radius: number;
};
