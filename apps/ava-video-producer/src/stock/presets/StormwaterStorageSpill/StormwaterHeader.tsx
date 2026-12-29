import { FIT_TEXT_SIZES } from "../../primitives/FitText/wrapTextToLines";
import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import type { StormwaterType } from "./StormwaterLabel/useStormwaterType";
import type { Input } from "./StormwaterStorageSpill.schema";
import type { ReactNode } from "react";

type Props = { input: Input; type: StormwaterType };

/** Where and when the storm is, and what the volumes do not claim. */
export function StormwaterHeader({ input, type }: Readonly<Props>): ReactNode {
  const { boundary, copy } = input;
  const lines = [
    {
      path: ["boundary", "locationLabel"],
      text: boundary.locationLabel,
      ...{ x: 40, y: 34, width: 420, maxLines: 3, bottom: 84 },
    },
    {
      path: ["boundary", "periodLabel"],
      text: boundary.periodLabel,
      ...{ x: 500, y: 34, width: 420, maxLines: 3, bottom: 84 },
    },
    {
      path: ["copy", "disclaimer"],
      text: copy.disclaimer,
      ...{ x: 40, y: 593, width: 880, maxLines: 1, bottom: 597 },
    },
  ];
  return lines.map(({ path, ...line }) => {
    const slotId = path.join(".");
    // The small print has one line of its own, however large the names are.
    const fontSize = line.maxLines === 1 ? FIT_TEXT_SIZES[0] : type.name;
    return (
      <LabelInRoom
        key={slotId}
        {...line}
        fontSize={fontSize}
        fit={{ slotId, fieldPath: path }}
      />
    );
  });
}
