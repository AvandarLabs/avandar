import { FittedLabel } from "../../primitives/RoomyLabel/FittedLabel";
import { SCALE, WORDS } from "./volumePlaceHelpers";
import type { LabelRoom } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { TypeStep } from "../../primitives/RoomyLabel/useFittingType";
import type { Input } from "./EqualCountUnequalVolume.schema";
import type { ReactNode } from "react";

type Line = Omit<LabelRoom, "text"> & { x: number; step: TypeStep };

const { x, width, fullWidth } = WORDS;

/** The room and the size of each line. */
const LINES = {
  count: { x, y: 45, bottom: 76, width, maxLines: 2, step: "md" },
  size: { x: SCALE.x, y: 45, bottom: 62, width: 480, maxLines: 1, step: "md" },
  basis: {
    ...{ x: SCALE.x, y: 72, bottom: 97 },
    ...{ width: 480, maxLines: 2, step: "3xs" },
  },
  proxyNote: {
    ...{ x, y: 534, bottom: 560 },
    ...{ width: fullWidth, maxLines: 2, step: "xs" },
  },
  example: {
    ...{ x, y: 574, bottom: 597 },
    ...{ width: fullWidth, maxLines: 2, step: "3xs" },
  },
} satisfies Record<string, Line>;

/** What is counted, what is measured, and what the count does not tell. */
export function VolumeWords({ input }: Readonly<{ input: Input }>): ReactNode {
  const { copy, measure } = input;
  return (
    <g>
      {(["count", "size", "proxyNote", "example"] as const).map((key) => {
        return (
          <FittedLabel
            key={key}
            text={copy[key]}
            fieldPath={["copy", key]}
            {...LINES[key]}
          />
        );
      })}
      <FittedLabel
        text={measure.basisLabel}
        fieldPath={["measure", "basisLabel"]}
        {...LINES.basis}
      />
    </g>
  );
}
