/** The parts of a chat turn that identify the conversation it belongs to. */
export type ChatTurnIdentity = Readonly<{
  workspaceId: string;
  currentUser?: Readonly<{ id: string }>;
  sessionId?: string;
  chatGeneration: number;
}>;

/**
 * Builds the start of every conversation key one user has in one workspace,
 * up to the separator before the chat's own part. Dropping a user's older
 * chats matches on it.
 */
export function buildConversationOwnerPrefix(
  turn: Pick<ChatTurnIdentity, "workspaceId" | "currentUser">,
): string {
  const owner = JSON.stringify([turn.workspaceId, turn.currentUser?.id ?? ""]);
  return `${owner.slice(0, -1)},`;
}

/**
 * Builds the key that identifies one chat: its workspace, user, session, and
 * generation, JSON encoded so delimiters in ids cannot collide. Conversations
 * and turn ownership claims are both stored under it, so every caller must
 * build the key here for a claim to match its conversation.
 */
export function buildConversationKey(turn: ChatTurnIdentity): string {
  const chat = JSON.stringify([turn.sessionId ?? "", turn.chatGeneration]);
  return `${buildConversationOwnerPrefix(turn)}${chat.slice(1)}`;
}
