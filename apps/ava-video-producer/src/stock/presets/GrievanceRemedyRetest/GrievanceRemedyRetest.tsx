import { AnswerMark } from "./AnswerMark";
import { ComplaintMarker } from "./ComplaintMarker";
import { RemedyObject } from "./RemedyObject/RemedyObject";
import { RemedyPart } from "./RemedyPart";
import { RemedyPeople } from "./RemedyPeople/RemedyPeople";
import { RemedyWords } from "./RemedyWords";
import { ToolBag } from "./ToolBag";
import { useRemedyScene } from "./useRemedyScene";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./GrievanceRemedyRetest.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * A resident tries an object that does not work, a worker replaces a part, and
 * the resident tries the same spot again before they answer. Whether it works
 * and whether the resident accepts are two separate facts.
 */
export function GrievanceRemedyRetest({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const scene = useRemedyScene({ frame, input });
  const { object, part, complaint, hands, objectState, response } = scene;
  const { kind } = input.object;
  const isSolved = response === "accepted";
  return (
    <g data-complaint-state={isSolved ? "closed" : "open"}>
      <g data-object-state={objectState}>
        <RemedyObject {...{ kind, object, accent }} />
        {part ? (
          <RemedyPart {...{ kind, part }} light={object.light} />
        ) : undefined}
      </g>
      <ToolBag />
      <RemedyPeople {...{ hands, accent }} />
      {complaint ? (
        <ComplaintMarker place={complaint} {...{ isSolved, accent }} />
      ) : undefined}
      <AnswerMark {...{ response, accent }} />
      <RemedyWords {...{ frame, input, response }} />
    </g>
  );
}
