import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { CapacityTray } from "./CapacityTray";
import { CAPACITY_CUES } from "./getSeatingSpan";
import { LimitLabel } from "./LimitLabel";
import { ResourceTabs } from "./ResourceTabs";
import { useCapacityState } from "./useCapacityState";
import { WaitingTitle } from "./WaitingTitle";
import { WorkspaceWords } from "./WorkspaceWords";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./WorkspaceCapacityExtension.schema";
import type { ReactNode } from "react";

/** Authored resource collections, allowances and explicit choice. */
export type Props = GraphicProps & { input: Input };

/**
 * A workspace gets more places only if that is what was chosen. The places
 * are there first, and then the waiting tabs move in.
 */
export function WorkspaceCapacityExtension({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const state = useCapacityState({ frame, input });
  const isAnyoneWaiting = state.requests.some(({ isSeated }) => {
    return !isSeated;
  });
  return (
    <g data-selected-limit={input.allowances[state.allowance].limit}>
      <WorkspaceWords {...{ input, frame }} />
      <LimitLabel {...{ input, allowance: state.allowance }} />
      <CapacityTray {...{ input, state, accent }} />
      <ResourceTabs
        {...{ input, state, accent }}
        collection="existingResources"
      />
      <CueFadeIn
        frame={frame}
        cue={CAPACITY_CUES.asked}
        last={CAPACITY_CUES.waiting}
        step="reveal"
      >
        {isAnyoneWaiting ? <WaitingTitle input={input} /> : null}
        <ResourceTabs
          {...{ input, state, accent }}
          collection="requestedResources"
        />
      </CueFadeIn>
    </g>
  );
}
