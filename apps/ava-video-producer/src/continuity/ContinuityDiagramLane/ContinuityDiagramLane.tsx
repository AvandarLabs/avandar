import { Fragment } from "react";
import { DiagramConnector } from "../DiagramConnector/DiagramConnector";
import { FloatingDiagram } from "./FloatingDiagram/FloatingDiagram";
import { ResultTile } from "./ResultTile/ResultTile";
import { StillDiagram } from "./StillDiagram/StillDiagram";
import type { ContinuityBeat } from "../continuitySchema/continuitySchema";
import type { ReactNode } from "react";

type Props = {
  content: Extract<ContinuityBeat["content"], { kind: "composite" }>;
  frame: number;
  accent: string;
};
/**
 * The mark in the product and the pictures that explain it, traveling or still,
 * share the full native product stage.
 */
export function ContinuityDiagramLane({
  content,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <DiagramConnector content={content} frame={frame} accent={accent} />
      {content.diagrams.map((diagram) => {
        return diagram.pose === "still" ? (
          <Fragment key={diagram.at}>
            <StillDiagram
              diagram={diagram}
              frame={frame}
              accent={accent}
              hasPort={content.effect === "signal"}
            />
            <ResultTile diagram={diagram} frame={frame} accent={accent} />
          </Fragment>
        ) : (
          <FloatingDiagram
            key={diagram.at}
            content={content}
            diagram={diagram}
            frame={frame}
          />
        );
      })}
    </>
  );
}
