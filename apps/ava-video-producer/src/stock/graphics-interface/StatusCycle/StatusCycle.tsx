import { Panel } from "../../graphics-common/Panel";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ActiveStateLabels } from "./ActiveStateLabels";
import { getStatusProgressFromFrame } from "./getStatusProgressFromFrame";
import { ProcessingSpinner } from "./ProcessingSpinner";
import { StateTimelineMarker } from "./StateTimelineMarker";
import { StatusCompletion } from "./StatusCompletion";
import { STATUS_PANEL } from "./StatusCycle.constants";
import { StatusDial } from "./StatusDial";
import { StatusHeading } from "./StatusHeading";
import { StatusProgress } from "./StatusProgress";
import { StatusTaskSummary } from "./StatusTaskSummary";
import type { Props } from "./StatusCycle.types";
import type { ReactNode } from "react";

/** Renders the authored status study for StockGraphic at a given frame. */
export function StatusCycle(props: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const state = getStatusProgressFromFrame({
    input: props.input,
    frame: props.frame,
    motion,
  });
  const drawing = { ...props, ...tokens, atomic, shapes, motion, ...state };
  const terminalOutcome = state.isSuccess ? "success" : "neutral";
  return (
    <g data-terminal-outcome={state.isTerminal ? terminalOutcome : undefined}>
      <StatusHeading {...drawing} />
      <Panel {...STATUS_PANEL}>
        <StatusDial {...drawing} />
        {state.isBusy ? (
          <ProcessingSpinner {...drawing} />
        ) : (
          <StatusCompletion {...drawing} />
        )}
        <ActiveStateLabels {...drawing} />
        {props.input.showProgress ? <StatusProgress {...drawing} /> : null}
        <StatusTaskSummary
          {...drawing}
          showProgress={props.input.showProgress}
        />
      </Panel>
      {props.input.states.map((step, stateIndex) => {
        return (
          <StateTimelineMarker
            key={step.at}
            {...{ ...drawing, state: step, stateIndex }}
          />
        );
      })}
    </g>
  );
}
