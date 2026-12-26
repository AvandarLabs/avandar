import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD } from "../recognitionLayout.constants";
import { TAB, type MakerTab } from "./useMakerTab";
import type { ReactNode } from "react";

type Props = {
  workId: string;
  index: number;
  /** The left edge of the card. */
  x: number;
  tab: MakerTab;
  line: { stroke: string; strokeWidth: number };
};

/** The maker's name on a tab that stands on the card like on a folder. */
export function AuthorshipTab({
  workId,
  index,
  x,
  tab: { top, width, room, type },
  line,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const left = x + TAB.inset;
  const right = left + width;
  // Its foot stays open, where it stands on the card.
  const outline = `M${left} ${CARD.top} V${top} H${right} V${CARD.top}`;
  return (
    <>
      <g data-authorship-tab={workId}>
        <rect
          x={left}
          y={top}
          width={width}
          height={CARD.top - top}
          fill={color.surface}
        />
        <SteadyShape
          shape={{ kind: "path", d: outline }}
          profile={sketch.shape}
          {...line}
        />
      </g>
      <RoomyLabel
        {...room}
        x={left + TAB.padding}
        type={type}
        card="surface"
        fit={{
          slotId: `contributions.${index}.authorship`,
          fieldPath: ["people", "contributor"],
        }}
      />
    </>
  );
}
