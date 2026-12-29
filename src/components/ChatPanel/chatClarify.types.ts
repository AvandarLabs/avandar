import type { ChatClarifyRequest } from "$/types/chat.types";

/**
 * A pending clarification request carrying the optional Dexie audit-log id and
 * owning assistant message id so the UI correlates answers back to telemetry
 * and hides only the reply that asked the card. Extracted here (rather than
 * colocated with the chat runtime) so the clarification card and
 * turn-application helpers can share it without importing the runtime.
 */
export type ChatClarifyRequestWithAudit = ChatClarifyRequest & {
  auditId?: string;
  assistantMessageId?: string;
};

/** Resolves a discovery query to concrete column values or an error. */
export type DiscoveryResolver = (
  parameters: Readonly<{
    query: string;
    column: string;
    /** Prompt-derived values to look up beyond the discovery's own list. */
    candidateValues?: readonly string[];
  }>,
) => Promise<{ values: string[] } | { error: string }>;
