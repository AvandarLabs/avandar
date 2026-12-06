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

/** A prepared or held card never depicts a completed contact. */
export function ContactCard(props: Readonly<Props>): ReactNode {
  const { contact, pose, color } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const container = _getCardContainer(pose, scales.corner(5));
  const copy = useContactCardCopy(props, container);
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

function useContactCardCopy(
  { contact, pose, labels, witnesses, index }: Readonly<Props>,
  container: TextFitContainer,
): ComponentProps<typeof LabelSlots> {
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
      _getStatusFit(index, pose.status, container),
    ],
    labels: [
      [contact.label, pose.x + 10, pose.y + 16, 330, 12, 3],
      _getStatusLabel(pose, labels),
    ],
  };
}

function _getStatusLabel(pose: ContactPose, labels: Input["labels"]): Label {
  return [labels[pose.status], pose.x + 10, pose.y + 64, 330, 12, 3];
}

function _getStatusFit(
  index: number,
  status: ContactStatus,
  container: TextFitContainer,
): TextFitHint {
  return {
    slotId: `plannedContacts.${index}.status.${status}`,
    fieldPath: ["labels", status],
    container,
  };
}

function _getCardContainer(
  { x, y }: Pick<ContactPose, "x" | "y">,
  radius: number,
): TextFitContainer {
  return { left: x, top: y, width: 350, height: 100, radius, stroke: 0.5 };
}

type StatusWitnessOptions = {
  collector: TextFitCollector;
  role: ResolvedTypeStyle;
  witness: ContactPose;
  labels: Input["labels"];
  index: number;
  radius: number;
};

function _reportStatusWitness({
  collector,
  role,
  witness,
  labels,
  index,
  radius,
}: Readonly<StatusWitnessOptions>): void {
  const [text, x, y, width, fontSize, maxLines] = _getStatusLabel(
    witness,
    labels,
  );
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
      hint: _getStatusFit(
        index,
        witness.status,
        _getCardContainer(witness, radius),
      ),
    }),
  );
}
