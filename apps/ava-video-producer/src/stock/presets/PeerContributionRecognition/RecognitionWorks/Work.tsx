import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { CARD, getCardLeft } from "../recognitionLayout.constants";
import { useAnswerPaint } from "../useAnswerPaint";
import { AuthorshipTab } from "./AuthorshipTab";
import { MakerByline } from "./MakerByline";
import { useMakerTab } from "./useMakerTab";
import { WorkCard } from "./WorkCard";
import { WorkTitle } from "./WorkTitle";
import type { Input } from "../PeerContributionRecognition.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  frame: number;
  accent: string;
  /** When its title and its maker come in. */
  cue: { cue: number; last: number; step: "reveal" };
};

/**
 * One piece of work with its title and its maker. Only the chosen one takes the
 * accent, once it is touched.
 */
export function Work({
  input,
  index,
  frame,
  accent,
  cue,
}: Readonly<Props>): ReactNode {
  const { contributions, focusedContributionId, people } = input;
  const { id, artifact } = contributions[index];
  const isChosen = id === focusedContributionId;
  const paint = useAnswerPaint({
    frame,
    accent,
    answer: isChosen ? "answer" : undefined,
  });
  const line = { stroke: paint.line, strokeWidth: useCappedStroke("default") };
  const tab = useMakerTab(people.contributor);
  const x = getCardLeft({ index, numWorks: contributions.length });
  return (
    <>
      <CueFadeIn frame={frame} {...cue}>
        <g data-contribution-caption={id}>
          <WorkTitle
            contributions={contributions}
            index={index}
            x={x}
            floor={input.showAuthorshipTab ? tab.top : CARD.top}
            color={paint.words}
          />
        </g>
        {input.showAuthorshipTab ? (
          <AuthorshipTab workId={id} {...{ index, x, tab, line }} />
        ) : isChosen ? (
          <MakerByline name={people.contributor} {...{ index, x }} />
        ) : undefined}
      </CueFadeIn>
      <WorkCard {...{ id, artifact, isChosen, x, accent, line }} />
    </>
  );
}
