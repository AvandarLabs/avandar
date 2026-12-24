import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./ChartFocusEdit.schema";
import type { ChartScene } from "./getChartSceneFromFrame";
import type { ReactNode } from "react";

type Props = { headings: Input["headings"]; scene: ChartScene };

/** The column of every heading. */
const COLUMN = { x: 64, width: 832 };
/** Fitted heading sizes, which `LabelInRoom` checks against measured widths. */
const TITLE_FONT_SIZE = 24;
const STATE_FONT_SIZE = 14;

/**
 * The title, and under it the name of the state the chart is in. The second
 * state's name takes the place of the first in one frame, because two texts
 * that fade across each other in one place cannot be read.
 */
export function ChartHeadings({ headings, scene }: Readonly<Props>): ReactNode {
  const { isRefined, arrival } = scene;
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const state = isRefined ? "after" : "before";
  return (
    <g>
      <LabelInRoom
        {...COLUMN}
        text={headings.title}
        y={50}
        fontSize={TITLE_FONT_SIZE}
        maxLines={2}
        bottom={100}
        fit={{ slotId: "headings.title", fieldPath: ["headings", "title"] }}
      />
      <g data-state-heading={state} opacity={isRefined ? arrival : 1}>
        <LabelInRoom
          key={state}
          {...COLUMN}
          text={headings[state]}
          y={119}
          fontSize={STATE_FONT_SIZE}
          maxLines={1}
          bottom={130}
          color={isRefined ? color.text : color.textMuted}
          fit={{
            slotId: `headings.${state}`,
            fieldPath: ["headings", state],
          }}
        />
      </g>
    </g>
  );
}
