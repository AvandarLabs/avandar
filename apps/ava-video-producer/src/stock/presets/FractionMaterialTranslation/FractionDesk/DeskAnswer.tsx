import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { FRACTION_CUES } from "../fractionCues.constants";
import type { Input } from "../FractionMaterialTranslation.schema";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ComponentProps<typeof LabelInRoom>,
  "anchor" | "bottom" | "fontSize" | "width" | "x" | "y"
> & {
  frame: number;
  fraction: Input["fraction"];
  index: number;
};

/** The fraction of one material. It shows once all its parts are full. */
export function DeskAnswer({
  frame,
  fraction: { denominator, numerator },
  index,
  ...line
}: Readonly<Props>): ReactNode {
  return frame < FRACTION_CUES.chosen ? undefined : (
    <LabelInRoom
      {...line}
      text={`${numerator} / ${denominator}`}
      maxLines={1}
      fit={{
        slotId: `representations.${index}.notation`,
        fieldPath: ["fraction"],
      }}
    />
  );
}
