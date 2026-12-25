import { CARD, CARD_PADDING, getRowTop } from "../consentLayout.constants";
import { useStackedLabels } from "../useStackedLabels";
import type { LabelRoom } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../ReferralConsentWithdrawal.schema";
import type { ContactPose } from "../useConsentScene";

/** The authored words for what a permission covers, and the field they are. */
type Scope = { field: "recipient" | "purpose"; text: string };

type ContactLabels = {
  label: LabelRoom;
  status: LabelRoom;
  /** Only on a contact that is held, and only if there are words for it. */
  scope: LabelRoom | undefined;
};

/** One of the words on a card, and which place from the top it takes. */
type Wording = Readonly<{
  place: number;
  text: string;
  name: string;
  fieldPath: LabelRoom["fit"]["fieldPath"];
}>;

/** The room for words between the edges of a card. */
const WIDTH = CARD.width - 2 * CARD_PADDING;

/** Whom the permission was for, or else what for if the input shows that. */
function _getScope({
  pose: { slip },
  input,
}: Readonly<{ pose: ContactPose; input: Input }>): Scope | undefined {
  const { recipient, purpose } = slip.permission;
  if (recipient.trim()) {
    return { field: "recipient", text: recipient };
  }
  return input.showPurpose && purpose.trim()
    ? { field: "purpose", text: purpose }
    : undefined;
}

/** Everything about a wording but how high it stands. */
function _getRoomOnCard({
  pose: { index, x },
  radius,
  text,
  name,
  fieldPath,
}: Omit<Wording, "place"> & Readonly<{ pose: ContactPose; radius: number }>) {
  const container: TextFitContainer = {
    left: x,
    top: getRowTop(index),
    width: CARD.width,
    height: CARD.height,
    radius,
    stroke: 0.5,
  };
  const slotId = `plannedContacts.${index}.${name}`;
  return {
    x: x + CARD_PADDING,
    width: WIDTH,
    maxLines: 3,
    text,
    fit: { slotId, fieldPath, container },
  };
}

/** The places of a contact's words, which are the same for every status. */
function useContactPlaces({
  pose,
  input: { labels },
  scope,
}: Readonly<{ pose: ContactPose; input: Input; scope: Scope | undefined }>) {
  const top = getRowTop(pose.index);
  return useStackedLabels({
    labels: [
      [pose.contact.label],
      [labels.permitted, labels.withdrawn, labels.held],
      [scope?.text ?? ""],
    ],
    width: WIDTH,
    top: top + CARD_PADDING,
    bottom: top + CARD.height - CARD_PADDING,
  });
}

/**
 * The words of one `ContactCard` and the room each has. Every status keeps to
 * the same place, and the line for the scope is kept free from the start.
 */
export function useContactLabels({
  pose,
  input,
  radius,
}: Readonly<{
  pose: ContactPose;
  input: Input;
  radius: number;
}>): ContactLabels {
  const { index, contact, status, slip } = pose;
  const scope = _getScope({ pose, input });
  const places = useContactPlaces({ pose, input, scope });
  const getLabel = ({ place, ...wording }: Wording): LabelRoom => {
    return {
      ...places[place],
      ..._getRoomOnCard({ ...wording, pose, radius }),
    };
  };
  return {
    label: getLabel({
      place: 0,
      text: contact.label,
      name: "label",
      fieldPath: ["plannedContacts", index, "label"],
    }),
    status: getLabel({
      place: 1,
      text: input.labels[status],
      name: `status.${status}`,
      fieldPath: ["labels", status],
    }),
    scope:
      scope && status === "held"
        ? getLabel({
            place: 2,
            text: scope.text,
            name: "scope",
            fieldPath: ["permissions", slip.index, scope.field],
          })
        : undefined,
  };
}
