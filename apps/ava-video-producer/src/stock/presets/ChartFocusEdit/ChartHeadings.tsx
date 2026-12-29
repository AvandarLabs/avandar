import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ChartLabel } from "./chartLabels/ChartLabel";
import type { Input } from "./ChartFocusEdit.schema";
import type { ReactNode } from "react";

type Props = {
  headings: Input["headings"];
  /** Whether the chart is in its second state. */
  isRefined: boolean;
};

/** The column of every heading. */
const COLUMN = { x: 64, width: 832 };
/** The title and the state's name, each with its baseline and its room. */
const TITLE = { ...COLUMN, y: 50, maxLines: 2, top: 14, bottom: 100 };
const STATE = { ...COLUMN, y: 119, maxLines: 1, top: 100, bottom: 130 };
/** The title in the themes that ship. It keeps its lead when labels grow. */
const TITLE_FONT_SIZE = 24;

/**
 * The title, and under it the name of the state the chart is in. The second
 * state's name takes the place of the first in one frame, because two texts
 * that fade across each other in one place cannot be read.
 */
export function ChartHeadings({
  headings,
  isRefined,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const state = isRefined ? "after" : "before";
  return (
    <g>
      <ChartLabel
        room={{
          ...TITLE,
          text: headings.title,
          fit: { slotId: "headings.title", fieldPath: ["headings", "title"] },
        }}
        baselineSize={TITLE_FONT_SIZE}
      />
      <g data-state-heading={state}>
        <ChartLabel
          key={state}
          room={{
            ...STATE,
            text: headings[state],
            fit: {
              slotId: `headings.${state}`,
              fieldPath: ["headings", state],
            },
          }}
          color={isRefined ? color.text : color.textMuted}
        />
      </g>
    </g>
  );
}
