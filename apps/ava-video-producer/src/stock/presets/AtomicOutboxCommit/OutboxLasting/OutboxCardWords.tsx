import { PickerLabel } from "../../GroupedValuePicker/PickerLabel";
import { usePickerCardInk } from "../../GroupedValuePicker/usePickerCardInk";
import { usePickerType } from "../../GroupedValuePicker/usePickerType";
import { OUTBOX_CARD } from "../outboxLayout.constants";
import { OutboxLiteral } from "../OutboxLiteral";
import type {
  TextFitContainer,
  TextFitHint,
} from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  box: TextFitContainer;
  heading: { text: string; fit: TextFitHint };
  value: { text: string; slotId: string; fieldPath: readonly string[] };
  /** The identifier of the edit, if it is to be seen. */
  identifier: { text: string; slotId: string } | undefined;
};

/** The places on a card, from its upper edge down. */
const PLACES = { heading: 23, headingEnd: 56, value: 77, identifier: 100 };

/** What a lasting card says: a heading, the exact value, the identifier. */
export function OutboxCardWords({
  box,
  heading,
  value,
  identifier,
}: Readonly<Props>): ReactNode {
  const color = usePickerCardInk("elevated");
  const x = box.left + OUTBOX_CARD.inset;
  const room = {
    text: heading.text,
    y: box.top + PLACES.heading,
    bottom: box.top + PLACES.headingEnd,
    width: OUTBOX_CARD.wordsWidth,
    maxLines: 3,
  };
  const type = usePickerType({ step: "3xs", rooms: [room] });
  const literal = { x, color, container: box };
  return (
    <>
      <PickerLabel
        {...room}
        x={x}
        type={type}
        fit={heading.fit}
        card="elevated"
      />
      <OutboxLiteral
        {...literal}
        y={box.top + PLACES.value}
        value={value.text}
        slotId={value.slotId}
        fieldPath={value.fieldPath}
      />
      {identifier ? (
        <OutboxLiteral
          {...literal}
          y={box.top + PLACES.identifier}
          value={identifier.text}
          slotId={identifier.slotId}
          fieldPath={["change", "id"]}
        />
      ) : undefined}
    </>
  );
}
