import { useMessage, useThread } from "@assistant-ui/react";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Loader, Text } from "@mantine/core";
import { useEffect, useState, useSyncExternalStore } from "react";
import { getSelectedChatSessionKindFromSessions } from "@/components/ChatPanel/ChatSessionProvider/getSelectedChatSessionKindFromSessions";
import { useChatSessions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import { getOpeningStepFromMessages } from "@/components/ChatPanel/ChatThread/AssistantMessage/AssistantProgress/getOpeningStepFromMessages/getOpeningStepFromMessages";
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

function _getInitialHeldStep(
  options: Readonly<{
    messageId: string;
    openingStep: ChatTurnStep;
    reportedStep: ChatTurnStep | undefined;
  }>,
): { initialValue: ChatTurnStep; initialHeldSince: number | undefined } {
  const { messageId, openingStep, reportedStep } = options;
  const shownAt = ChatTurnProgressStore.getOpeningShownAt(messageId);
  if (shownAt === undefined) {
    return { initialValue: openingStep, initialHeldSince: undefined };
  } else if (Date.now() - shownAt < HOLD_MS) {
    return { initialValue: openingStep, initialHeldSince: shownAt };
  } else {
    return {
      initialValue: reportedStep ?? openingStep,
      initialHeldSince: undefined,
    };
  }
}

function useRecordOpeningShown(messageId: string): void {
  useEffect(
    function recordOpeningShown() {
      if (ChatTurnProgressStore.getOpeningShownAt(messageId) === undefined) {
        ChatTurnProgressStore.markOpeningShown({
          messageId,
          shownAt: Date.now(),
        });
      }
    },
    [messageId],
  );
}

type Props = {
  messageId: string;
};

/**
 * Draws the live progress indicator and step label for one assistant reply.
 * `AssistantProgress` mounts this for one reply message id. The user sees
 * moving dots and one line that says what Avandar is doing.
 */
export function AssistantProgressBody({ messageId }: Props): ReactNode {
  const { i18n } = useLingui();
  const index = useMessage((message) => {
    return message.index;
  });
  const sessionKind = getSelectedChatSessionKindFromSessions(useChatSessions());
  const openingStep = useThread((thread) => {
    return getOpeningStepFromMessages({
      messages: thread.messages,
      index,
      sessionKind,
    });
  });
  const reportedStep = useSyncExternalStore(
    ChatTurnProgressStore.subscribe,
    () => {
      return ChatTurnProgressStore.getStep(messageId);
    },
  );
  const [{ initialValue, initialHeldSince }] = useState(() => {
    return _getInitialHeldStep({ messageId, openingStep, reportedStep });
  });

  useRecordOpeningShown(messageId);

  const step = useHeldValue({
    value: reportedStep ?? openingStep,
    initialValue,
    initialHeldSince,
    holdMs: HOLD_MS,
  });
  return (
    <div className={css.assistantProgress}>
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
