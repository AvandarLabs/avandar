import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCenteredTextLayout } from "../ballotCopy/getCenteredTextLayout";
import { getNumTextLines } from "../ballotCopy/getNumTextLines";
import { BallotText } from "../BallotText";
import type {
  TextFitContainer,
  TextFitHint,
} from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  id: string;
  maxLines: number;
  /** Names the field, and the paper the ID must stay on. */
  fit: TextFitHint & { container: TextFitContainer };
};

/** Bare paper left and right of an ID. */
const MARGIN = 7;
const FONT_SIZE = 12;

/** A ballot's ID, written across the middle of its unfolded paper. */
export function BallotId({ id, maxLines, fit }: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { left, top, width, height } = fit.container;
  const column = {
    text: id,
    width: width - 2 * MARGIN,
    fontSize: FONT_SIZE,
    maxLines,
  } as const;
  return (
    <BallotText
      {...column}
      x={left + MARGIN}
      {...getCenteredTextLayout({
        top,
        height,
        role,
        fontSize: FONT_SIZE,
        numLines: getNumTextLines({ ...column, role }),
      })}
      fit={fit}
    />
  );
}
