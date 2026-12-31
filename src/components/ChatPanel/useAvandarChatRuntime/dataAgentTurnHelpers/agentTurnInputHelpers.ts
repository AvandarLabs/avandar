import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import {
  EARLIER_DASHBOARD_TEXT,
  hideEarlierDashboardRefs,
} from "@/lib/agent/dataAgent/pagePrivacy/hideEarlierPlaceholders/hideEarlierPlaceholders";
import type { AgentGadgetContext } from "$/agent/mentions/AgentGadgetContext";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { createHostedDashboardNameMasker } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/agentTurnDashboardHelpers/agentTurnDashboardHelpers";
import type { AgentTurnGadgetContext } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { AgentTurnInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import type { SqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";

/** A ref's loaded context, or `unavailable` when it was not loaded. */
export function getGadgetContextFromRef(
  options: Readonly<{
    gadgetContext: AgentTurnGadgetContext | undefined;
    ref: Gadget.Ref;
  }>,
): AgentGadgetContext {
  const { gadgetContext, ref } = options;
  return (
    gadgetContext?.contexts?.get(ChatMentionToken.buildRefKey(ref)) ?? {
      kind: "unavailable",
      ref,
    }
  );
}

/** Builds current gadget blocks for `buildAgentTurnInputs`. */
export function makeTurnGadgetContextsFromQuestion(
  options: Readonly<{
    gadgetContext: AgentTurnGadgetContext | undefined;
    question: string;
  }>,
): { attached: AgentGadgetContext[]; mentioned: AgentGadgetContext[] } {
  const { gadgetContext, question } = options;
  if (!gadgetContext?.contexts) {
    return { attached: [], mentioned: [] };
  }
  const toContext = (ref: Gadget.Ref): AgentGadgetContext => {
    return getGadgetContextFromRef({ gadgetContext, ref });
  };
  return {
    attached: gadgetContext.attachedRefs.map(toContext),
    mentioned: ChatMentionToken.refsFromText(question).map(toContext),
  };
}

/** True when `buildAgentTurnInputs` must retain the last known tray block. */
export function isTurnTrayUnknown(
  gadgetContext: Readonly<AgentTurnGadgetContext> | undefined,
): boolean {
  return (
    Boolean(gadgetContext && !gadgetContext.contexts) &&
    (gadgetContext?.attachedRefs.length ?? 0) > 0
  );
}

/**
 * Builds local reply restoration for `buildAgentTurnInputs` so hosted turn
 * replies can show restored placeholder values and dashboard names.
 */
export function buildHostedReplyInputs(
  options: Readonly<{
    hostedMasker:
      | ReturnType<typeof createHostedDashboardNameMasker>
      | undefined;
    vault: SqlPlaceholderVault;
  }>,
): Pick<AgentTurnInputs, "unmaskReplyText"> {
  const { hostedMasker, vault } = options;
  if (!hostedMasker) {
    return {};
  }
  return {
    unmaskReplyText: (text) => {
      const restored = hostedMasker.makeUnmaskedTextFromAliasedText(
        vault.unmaskText(text),
      );
      return hideEarlierDashboardRefs(restored.text).replaceAll(
        EARLIER_DASHBOARD_TEXT,
        "[dashboard]",
      );
    },
  };
}
