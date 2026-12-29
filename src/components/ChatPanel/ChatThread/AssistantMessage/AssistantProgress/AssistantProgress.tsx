import { useMessage, useThread } from "@assistant-ui/react";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Loader, Text } from "@mantine/core";
import { useSyncExternalStore } from "react";
import { getSelectedChatSessionKind } from "@/components/ChatPanel/ChatSessionProvider/getSelectedChatSessionKind";
import { useChatSessions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import { getOpeningStep } from "@/components/ChatPanel/ChatThread/AssistantMessage/AssistantProgress/getOpeningStep/getOpeningStep";
import { StillWorkingNote } from "@/components/ChatPanel/ChatThread/AssistantMessage/AssistantProgress/StillWorkingNote";
import { useHeldValue } from "@/components/ChatPanel/ChatThread/AssistantMessage/AssistantProgress/useHeldValue";
import { ChatTurnProgressStore } from "@/components/ChatPanel/ChatTurnProgress/ChatTurnProgressStore";
import css from "./AssistantProgress.module.css";
import type { ChatTurnStep } from "@/components/ChatPanel/ChatTurnProgress/ChatTurnStep.types";
import type { MessageDescriptor } from "@lingui/core";
import type { ReactNode } from "react";

/** The least time a line stays, so quick steps do not flicker. */
const HOLD_MS = 500;

const STEP_LABELS: Readonly<Record<ChatTurnStep, MessageDescriptor>> = {
  "using-answer": msg`Using your answer…`,
  "found-match": msg`Found a match in your data. Working on your answer…`,
  "looking-another-way": msg`Looking through your data another way…`,
  "fixing-error": msg`Fixing the error…`,
  "working-on-case-type": msg`Working on your case type…`,
  "working-on-question": msg`Working on your question…`,
  "reading-datasets": msg`Looking at your datasets…`,
  deciding: msg`Working out how to answer…`,
  "checking-values": msg`Checking the values in your data…`,
  "getting-results": msg`Getting the results from your data…`,
  "retrying-after-failure": msg`That did not work. Trying another way…`,
  "retrying-after-no-match": msg`Nothing matched. Trying another way…`,
  "preparing-for-dashboard": msg`Getting this ready for your dashboard…`,
  "using-plugin": msg`Using one of your plugins…`,
  "waiting-for-user": msg`Waiting for your OK…`,
  "loading-offline-assistant": msg`Getting the offline assistant ready…`,
};

/**
 * What a running reply shows until its content arrives: moving dots and one
 * line that says what Avandar is doing. The line opens with what the user
 * just did, then follows the steps the turn reports for this reply.
 */
export function AssistantProgress(): ReactNode {
  const { i18n } = useLingui();
  const messageId = useMessage((message) => {
    return message.id;
  });
  const index = useMessage((message) => {
    return message.index;
  });
  const sessionKind = getSelectedChatSessionKind(useChatSessions());
  const openingStep = useThread((thread) => {
    return getOpeningStep({ messages: thread.messages, index, sessionKind });
  });
  const reportedStep = useSyncExternalStore(
    ChatTurnProgressStore.subscribe,
    () => {
      return ChatTurnProgressStore.getStep(messageId);
    },
  );
  const step = useHeldValue({
    value: reportedStep ?? openingStep,
    holdMs: HOLD_MS,
  });
  return (
    <div className={css.progress}>
      <Loader type="dots" size="sm" color="neutral.5" aria-hidden />
      <div>
        <Text size="sm" c="neutral.7">
          {i18n._(STEP_LABELS[step])}
        </Text>
        {step === "waiting-for-user" ? null : <StillWorkingNote key={step} />}
      </div>
    </div>
  );
}
