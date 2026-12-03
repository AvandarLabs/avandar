import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSharedReadingCirclesTextSlots } from "./getSharedReadingCirclesTextSlots/getSharedReadingCirclesTextSlots";
import { ReadingBook } from "./ReadingBook/ReadingBook";
import { ReadingCheckedLabel } from "./ReadingCheckedLabel";
import { ReadingHeadings } from "./ReadingHeadings";
import { ReadingLearner } from "./ReadingLearner/ReadingLearner";
import { ReadingShelf } from "./ReadingShelf";
import { useSharedReadingCirclesPresentation } from "./useSharedReadingCirclesPresentation";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SharedReadingCircles.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };
/**
 * Carries a conserved set of books into explicitly authored reading circles.
 */
export function SharedReadingCircles(props: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const presentation = useSharedReadingCirclesPresentation(props);
  const { input, frame, accent } = props;
  const slots = getSharedReadingCirclesTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <ReadingHeadings input={input} />
        <ReadingShelf {...presentation} />
        {input.readingGroups.map((group, groupIndex) => {
          return (
            <ReadingBook
              key={group.bookId}
              input={input}
              groupIndex={groupIndex}
              frame={frame}
              accent={accent}
            />
          );
        })}
        {input.learners.map((learner, index) => {
          return (
            <ReadingLearner
              key={learner.id}
              learner={learner}
              index={index}
              input={input}
              frame={frame}
              accent={accent}
            />
          );
        })}
        <ReadingCheckedLabel slotId="caption" />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
