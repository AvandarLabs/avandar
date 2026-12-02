import { getFitFromSlot } from "../../../textFit/getFitFromSlot";
import { Text } from "../../../graphics-common/Text";
import type { SingleLineTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = Readonly<{
  label: SingleLineTextSlot;
  detail: SingleLineTextSlot;
}>;

/** The stage's title and note, centred under its icon. */
export function StageLabel({ label, detail }: Props): ReactNode {
  return (
    <>
      <Text
        role="cardTitle"
        x={label.x}
        y={label.y}
        anchor="middle"
        fit={getFitFromSlot(label)}
      >
        {label.text}
      </Text>
      <Text
        role="note"
        x={detail.x}
        y={detail.y}
        anchor="middle"
        fit={getFitFromSlot(detail)}
      >
        {detail.text}
      </Text>
    </>
  );
}
