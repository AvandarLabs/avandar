import { propEq } from "@avandar/utils";
import { PendingAcks } from "@/components/privacy/privacy-helpers/PendingAcks";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { ConsentAck } from "$/types/chat.types";

function _collectConsentAcks(
  claims: ReadonlyArray<(() => string | undefined) | undefined>,
): ConsentAck[] {
  return claims
    .reduceRight<ConsentAck[]>((acks, claim, messageIndex) => {
      const ackToken = claim?.();
      if (ackToken) {
        acks.push({
          ackToken,
          scope: { kind: "message_index", index: messageIndex },
        });
      }
      return acks;
    }, [])
    .reverse();
}

function _buildLastUserIndexByText(
  consentMessages: readonly ChatClientMessage.T[],
): Map<string, number> {
  const lastIndexByText = new Map<string, number>();
  consentMessages.forEach((message, index) => {
    if (message.role === "user") {
      lastIndexByText.set(message.content, index);
    }
  });
  return lastIndexByText;
}

/**
 * Prepares ownership-scoped claims for the newest filtered occurrence of each
 * user message without consuming tokens until dispatch. Used by
 * `chatModelTurnPreflight` when assembling a hosted turn's outgoing messages.
 */
export async function preparePendingConsentAcks(
  options: Readonly<{
    consentMessages: readonly ChatClientMessage.T[];
    workspaceId: string;
    userId: string | undefined;
    latestAckToken?: string;
  }>,
): Promise<() => ConsentAck[]> {
  const { consentMessages, workspaceId, userId, latestAckToken } = options;
  if (!workspaceId || !userId) {
    return () => {
      return [];
    };
  }
  const lastIndexByText = _buildLastUserIndexByText(consentMessages);
  const latestUserIndex = consentMessages.findLastIndex(propEq("role", "user"));
  const claims = await Promise.all(
    consentMessages.map(async (message, index) => {
      if (
        message.role !== "user" ||
        lastIndexByText.get(message.content) !== index
      ) {
        return undefined;
      }
      const ackToken = index === latestUserIndex ? latestAckToken : undefined;
      return PendingAcks.prepareAckForText({
        workspaceId,
        userId,
        text: message.content,
        ...(ackToken !== undefined ? { ackToken } : {}),
      });
    }),
  );
  return () => {
    return _collectConsentAcks(claims);
  };
}
