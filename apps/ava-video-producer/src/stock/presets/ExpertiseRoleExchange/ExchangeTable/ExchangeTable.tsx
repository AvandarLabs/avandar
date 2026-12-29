import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { PEOPLE_CUE } from "../getExchangeSchedule";
import { DemonstrationTool } from "./DemonstrationTool";
import { PassedBoard } from "./PassedBoard";
import { TableTop } from "./TableTop";
import type { Input } from "../ExpertiseRoleExchange.schema";
import type { ExchangeScene } from "../useExchangeScene";
import type { ReactNode } from "react";

type Props = Pick<ExchangeScene, "gripX" | "tool" | "toolExit" | "topicIndex"> &
  Pick<Input, "topics"> & {
    frame: number;
    accent: string;
  };

/**
 * The shared table with the one board on it, which stand there from the start,
 * and the tool on the board.
 */
export function ExchangeTable({
  gripX,
  tool,
  toolExit,
  topicIndex,
  topics,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g data-exchange-part="table">
      <TableTop accent={accent} />
      <PassedBoard {...{ gripX, accent }} />
      {tool ? (
        <CueFadeIn frame={frame} cue={PEOPLE_CUE} last={32} step="reveal">
          <DemonstrationTool
            {...{ tool, toolExit, topicIndex, frame, accent }}
            kind={topics[topicIndex].demonstration}
          />
        </CueFadeIn>
      ) : undefined}
    </g>
  );
}
