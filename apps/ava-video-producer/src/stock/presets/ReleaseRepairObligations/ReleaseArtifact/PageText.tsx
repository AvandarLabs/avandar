import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { MOST_PAGE_LINES, type PageWords } from "../usePageLayout";
import type { ReactNode } from "react";

type Props = {
  words: PageWords;
  /** The left side of the page. */
  artifactX: number;
};

/** Words that go where the page goes. */
export function PageText({
  words: { text, fit, fontSize, x, width, baseline, bottom },
  artifactX,
}: Readonly<Props>): ReactNode {
  return (
    <LabelInRoom
      {...{ text, fit, fontSize, width, bottom }}
      x={artifactX + x}
      y={baseline}
      maxLines={MOST_PAGE_LINES}
      color={useCardInk("copy")}
    />
  );
}
