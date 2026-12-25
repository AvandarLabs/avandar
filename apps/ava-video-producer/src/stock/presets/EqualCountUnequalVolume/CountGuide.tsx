import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getTabTop, TABS, WORDS } from "./volumePlaces";
import type { ReactNode } from "react";

type Props = {
  groupId: string;
  numItems: number;
  shelfY: number;
  accent: string;
};

/** From the guide to the tabs. */
const GAP = 12;

/** A line beside the tabs of a shelf that is as long as they are many. */
export function CountGuide({
  groupId,
  numItems,
  shelfY,
  accent,
}: Readonly<Props>): ReactNode {
  const { dash, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const top = getTabTop({ shelfY, index: 0 });
  const bottom = getTabTop({ shelfY, index: numItems - 1 }) + TABS.height;
  return (
    <g data-count-guide={groupId}>
      <SteadyShape
        shape={{ kind: "path", d: `M${WORDS.x - GAP} ${top} V${bottom}` }}
        profile={sketch.shape}
        fill="none"
        stroke={accent}
        strokeWidth={strokeWidth}
        strokeDasharray={dash.guide.join(" ")}
      />
    </g>
  );
}
