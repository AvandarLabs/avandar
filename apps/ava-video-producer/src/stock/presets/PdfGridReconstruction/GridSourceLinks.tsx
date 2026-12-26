import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getRowY,
  GRID_WIDTH,
  GRID_X,
  HEAD,
  ROW_HEIGHT,
} from "./gridLayoutHelpers";
import { getLinkProgress, getRowCue, HEAD_CUE } from "./gridScheduleHelpers";
import type { Input } from "./PdfGridReconstruction.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

/** The right side of the grid on the page. */
const START_X = GRID_X.source + GRID_WIDTH;

/** Lines from the head and the rows of the page to those of the table. */
export function GridSourceLinks({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const strokeWidth = useCappedStroke("hairline");
  if (!input.showSourceLinks || frame < HEAD_CUE) {
    return undefined;
  }
  const links = [
    { id: "head", cue: HEAD_CUE, y: HEAD.y + HEAD.height / 2 },
    ...input.grid.rows.map((_, rowIndex) => {
      const y = getRowY(rowIndex) + ROW_HEIGHT / 2;
      return { id: String(rowIndex), cue: getRowCue(rowIndex), y };
    }),
  ];
  return (
    <g data-source-links="true">
      {links.map(({ id, cue, y }) => {
        const progress = getLinkProgress({ frame, cue, motion });
        return progress > 0 ? (
          <g key={id} data-source-link={id}>
            <SteadyShape
              shape={{
                kind: "line",
                x1: START_X,
                x2: START_X + (GRID_X.result - START_X) * progress,
                y1: y,
                y2: y,
              }}
              profile={tokens.sketch.shape}
              stroke={accent}
              strokeWidth={strokeWidth}
              strokeDasharray={atomic.dash.dotted.join(" ")}
            />
          </g>
        ) : undefined;
      })}
    </g>
  );
}
