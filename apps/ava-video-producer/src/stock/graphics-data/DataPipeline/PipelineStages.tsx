import { PipelineConnector } from "./PipelineConnector";
import { PipelineMarker } from "./PipelineMarker";
import { PipelineStage } from "./PipelineStage/PipelineStage";
import type { Drawing } from "./DataPipeline.types";
import type { ReactNode } from "react";

type Props = Drawing;

/**
 * The connectors, the one traveling marker and the cards of `DataPipeline`.
 * Every part is keyed by its place, because two stages may share a name.
 */
export function PipelineStages(props: Readonly<Props>): ReactNode {
  const { stageXs } = props.layout;
  return (
    <>
      {stageXs.slice(0, -1).map((x, stageIndex) => {
        return (
          <PipelineConnector
            key={x}
            frame={props.frame}
            stageIndex={stageIndex}
            stageX={x}
          />
        );
      })}
      {stageXs.map((x, stageIndex) => {
        return (
          <PipelineStage
            key={x}
            stage={{ ...props.input.stages[stageIndex], x }}
            index={stageIndex}
            frame={props.frame}
            accent={props.accent}
            state={props.state.stages[stageIndex]}
          />
        );
      })}
      {props.state.transfer ? (
        <PipelineMarker
          frame={props.frame}
          accent={props.accent}
          transfer={props.state.transfer}
          stageX={stageXs[props.state.transfer.stageIndex]}
        />
      ) : null}
    </>
  );
}
