import { Text } from "../../../graphics-common/Text";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = Readonly<{
  x: number;
  label: string;
  detail: string;
  index: number;
}> &
  Pick<TextFitHint, "container" | "unsupportedGeometry">;

/** The stage's title and note, centred under its icon. */
export function StageLabel({
  x,
  label,
  detail,
  index,
  container,
  unsupportedGeometry,
}: Props): ReactNode {
  return (
    <>
      <Text
        role="cardTitle"
        x={x}
        y={341}
        anchor="middle"
        fit={{
          slotId: `stages.${index}.label`,
          fieldPath: ["stages", index, "label"],
          width: 152,
          classicReference: { fontId: "arial", fontSize: 22, width: 152 },
          container,
          unsupportedGeometry,
        }}
      >
        {label}
      </Text>
      <Text
        role="note"
        x={x}
        y={371}
        anchor="middle"
        fit={{
          slotId: `stages.${index}.detail`,
          fieldPath: ["stages", index, "detail"],
          width: 152,
          classicReference: { fontId: "arial", fontSize: 15, width: 152 },
          container,
          unsupportedGeometry,
        }}
      >
        {detail}
      </Text>
    </>
  );
}
