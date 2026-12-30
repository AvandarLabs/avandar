import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HEADING_COLUMNS } from "../ballotCopy/ballotCopy.constants";
import { getLineHeightAboveEdge } from "../ballotCopy/getLineHeightAboveEdge";
import { BallotText } from "../BallotText";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = { text: string; x: number; width: number; fit: TextFitHint };

/** First baseline, and the lowest a letter may reach: the closing note. */
const PLACE = { y: 514.5, bottom: 574 } as const;

/** What a lane counts: a project's name, or the heading of the abstentions. */
export function LaneName({ text, x, width, fit }: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const column = { ...HEADING_COLUMNS.laneName, text, width };
  return (
    <BallotText
      {...column}
      x={x}
      y={PLACE.y}
      lineHeight={getLineHeightAboveEdge({ ...column, ...PLACE, role })}
      fit={fit}
    />
  );
}
