/**
 * Builds the key that identifies one chat in one workspace. Conversations
 * and turn ownership claims are both stored under it, so every caller must
 * build the key here for a claim to match its conversation.
 */
export function makeConversationKeyFromTurn(
  turn: Readonly<{ workspaceId: string; chatGeneration: number }>,
): string {
  return `${turn.workspaceId}:${turn.chatGeneration}`;
}
