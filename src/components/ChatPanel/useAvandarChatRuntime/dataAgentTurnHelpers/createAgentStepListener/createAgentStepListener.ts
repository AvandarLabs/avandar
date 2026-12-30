import { match } from "ts-pattern";
import {
  ADD_DASHBOARD_BLOCK_TOOL,
  ASK_USER_TOOL,
  LOOKUP_VALUES_TOOL,
  RUN_QUERY_TOOL,
} from "$/agent/dataAgent/dataAgentTools";
import type { ChatTurnStep } from "@/components/ChatPanel/ChatTurnProgress/ChatTurnStep.types";
import type { AgentEvent } from "@earendil-works/pi-agent-core";

/**
 * The step a tool's work shows as. Asking the user is not work, so it has
 * none. Every other tool the agent offers belongs to a plugin.
 */
function _getToolStep(toolName: string): ChatTurnStep | undefined {
  return match(toolName)
    .returnType<ChatTurnStep | undefined>()
    .with(RUN_QUERY_TOOL.name, "plan_query", () => {
      return "getting-results";
    })
    .with(LOOKUP_VALUES_TOOL.name, () => {
      return "checking-values";
    })
    .with(ADD_DASHBOARD_BLOCK_TOOL.name, () => {
      return "preparing-for-dashboard";
    })
    .with(ASK_USER_TOOL.name, () => {
      return undefined;
    })
    .otherwise(() => {
      return "using-plugin";
    });
}

/**
 * Creates the listener that turns one run's agent events into steps, for
 * `dataAgentConversationLifecycle`. It reads only a tool's name and how its
 * query ended, never its arguments or its result. "Trying another way" waits
 * for the agent's next turn, so a run that ends after a failed query never
 * says it.
 */
export function createAgentStepListener(
  report: (step: ChatTurnStep) => void,
): (event: AgentEvent) => void {
  let nextTurnStep: ChatTurnStep = "deciding";
  return (event) => {
    if (event.type === "turn_start") {
      report(nextTurnStep);
      nextTurnStep = "deciding";
    }
    if (event.type === "tool_execution_start") {
      const step = _getToolStep(event.toolName);
      if (step) {
        report(step);
      }
    }
    if (event.type === "tool_execution_end") {
      const outcome: unknown = event.result?.details?.outcome;
      nextTurnStep = match(outcome)
        .returnType<ChatTurnStep>()
        .with("failed", () => {
          return "retrying-after-failure";
        })
        .with("empty", () => {
          return "retrying-after-no-match";
        })
        .with("rows", () => {
          return "deciding";
        })
        .otherwise(() => {
          return nextTurnStep;
        });
    }
  };
}
